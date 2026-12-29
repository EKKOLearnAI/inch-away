package com.ekkolearnai.inchaway;

import static org.junit.Assert.assertEquals;

import android.content.Context;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class PackageTest {
    @Test
    public void installedIdMatchesResources() {
        Context app = InstrumentationRegistry.getInstrumentation().getTargetContext();
        assertEquals(app.getString(R.string.package_name), app.getPackageName());
    }
}
