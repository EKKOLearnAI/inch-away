# 《一寸远方》项目约束

所有新增模型统一放在 `game/model-library/models/`，在 `game/model-library/registry.js` 登记并接入项目页面的模型库。片段和平台代码只调用模型，禁止在库外新建造型。建模前阅读 [建模规则](game/AGENTS.md) 和 [入库说明](game/model-library/README.md)，交付前执行 `npm run check:models` 与 `npm run test:models`。
