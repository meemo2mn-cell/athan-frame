package com.meemo.athanframe;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Opens the display after the tablet restarts or the app is updated. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        Intent i = new Intent(context, MainActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { context.startActivity(i); } catch (Exception ignored) { }
    }
}
