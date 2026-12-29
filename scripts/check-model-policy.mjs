import { readdirSync, readFileSync } from 'node:fs';
import ts from 'typescript';
import { registry } from '../game/model-library/registry.js';

const root = new URL('../', import.meta.url);
const models = 'game/model-library/models/';
const errors = [];
const factories = new Set();
const legacy = JSON.parse(readFileSync(new URL('game/model-library/legacy.json', root)));
const files = (dir) => readdirSync(new URL(dir, root), { withFileTypes: true });
const read = (path) => readFileSync(new URL(path, root), 'utf8');

// Existing geometry builders may be tuned in place. New factories belong to
// the library, including those added to a file that already builds models.
function inspect(path) {
  const src = ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true);
  const factory = path.startsWith(models);
  const id = path.slice(models.length, -3);
  const allowed = new Set(legacy[path]?.split(' '));
  let registered = false;
  function visit(node, scope = '<module>') {
    if (ts.isFunctionLike(node)) {
      const name = node.name ?? (ts.isVariableDeclaration(node.parent) ? node.parent.name : null);
      if (name) scope = name.getText(src);
    }
    if (ts.isNewExpression(node) || ts.isCallExpression(node)) {
      const expr = node.expression;
      const fn = ts.isPropertyAccessExpression(expr) ? expr.name.text : expr.text;
      if (
        factory &&
        fn === 'modelRoot' &&
        node.arguments?.length &&
        ts.isStringLiteral(node.arguments[0]) &&
        node.arguments[0].text === id
      )
        registered = true;
      const builds = ts.isNewExpression(node)
        ? /^(?:\w*Geometry|Mesh|SkinnedMesh|InstancedMesh|BatchedMesh|Surface|GLTFLoader|FBXLoader|OBJLoader)$/.test(
            fn,
          )
        : /^(?:mesh|geometry|box|ball|cyl|ring|rod|tube|modelRoot)$/.test(fn);
      if (builds && !factory && !allowed.has(scope)) {
        const line = src.getLineAndCharacterOfPosition(node.getStart(src)).line + 1;
        errors.push(path + ':' + line + ' ' + scope + ' 新增建模须放入 ' + models);
        allowed.add(scope);
      }
    }
    ts.forEachChild(node, (child) => visit(child, scope));
  }
  visit(src);
  if (factory) {
    factories.add(id);
    if (!Object.hasOwn(registry, id)) errors.push(path + ' 未在 registry.js 登记');
    if (!registered) errors.push(path + " 须使用对应的 modelRoot('" + id + "')");
  }
}

function scan(dir) {
  for (const entry of files(dir)) {
    const path = dir + entry.name;
    if (entry.isDirectory()) {
      if (!['node_modules', 'dist', '.vite'].includes(entry.name)) scan(path + '/');
    } else if (/\.(?:glb|gltf|fbx|obj|blend|usdz|stl)$/i.test(path)) {
      const id = path.slice(models.length).split('/')[0];
      if (!path.startsWith(models) || !Object.hasOwn(registry, id))
        errors.push(path + ' 模型资源须放入 ' + models + '<已登记的模型编号>/');
    } else if (/\.[cm]?[jt]sx?$/.test(path)) inspect(path);
  }
}
scan('game/');
scan('src/');
const names = new Set();
for (const [id, { name, category }] of Object.entries(registry)) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || !name || !category || names.has(name))
    errors.push('模型登记重复或不完整 ' + id);
  if (!factories.has(id)) errors.push('缺少模型生成文件 ' + models + id + '.js');
  names.add(name);
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else console.log('新增模型存放和登记检查通过');
