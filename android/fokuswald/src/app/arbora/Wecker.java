package app.arbora;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Feuert, wenn die Fokuszeit um ist, und meldet „Geschafft!“. */
public class Wecker extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        String t = i.getStringExtra("t"), x = i.getStringExtra("x");
        if (t == null || t.isEmpty()) return;
        if (Melder.vorne) return;          // App ist offen: sie zeigt das Ergebnis selbst
        Melder.endeGemeldet = true;
        Melder.melden(c, t, x == null ? "" : x);
    }
}
