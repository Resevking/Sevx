package app.fokuswald;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import java.lang.reflect.Constructor;
import java.lang.reflect.Method;

/** Benachrichtigungen: laufender Timer (mit Countdown) und „Baum fertig“ per Wecker – auch wenn die App zu ist.
 *  Gebaut gegen API 23, daher Kanäle und Countdown über Reflection. */
final class Melder {
    static final int LAUF = 1, ENDE = 2;
    static volatile boolean vorne = false;

    static NotificationManager nm(Context c) { return (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE); }

    static void kanaele(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        try {
            Class<?> k = Class.forName("android.app.NotificationChannel");
            Constructor<?> neu = k.getConstructor(String.class, CharSequence.class, int.class);
            Method anlegen = NotificationManager.class.getMethod("createNotificationChannel", k);
            anlegen.invoke(nm(c), neu.newInstance("fokus", "Baum fertig und Warnungen", 4));
            anlegen.invoke(nm(c), neu.newInstance("lauf", "Laufender Timer", 2));
        } catch (Exception e) { }
    }

    static Notification.Builder bauer(Context c, String kanal) {
        kanaele(c);
        if (Build.VERSION.SDK_INT >= 26) {
            try { return Notification.Builder.class.getConstructor(Context.class, String.class).newInstance(c, kanal); } catch (Exception e) { }
        }
        return new Notification.Builder(c);
    }

    static PendingIntent oeffnen(Context c) {
        Intent i = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    @SuppressWarnings("deprecation")
    static void melden(Context c, String titel, String text) {
        Notification.Builder b = bauer(c, "fokus")
            .setSmallIcon(R.drawable.ic_stat).setColor(0xFF11806A)
            .setContentTitle(titel).setContentText(text)
            .setStyle(new Notification.BigTextStyle().bigText(text))
            .setAutoCancel(true).setContentIntent(oeffnen(c))
            .setCategory(Notification.CATEGORY_REMINDER);
        if (Build.VERSION.SDK_INT < 26) { b.setPriority(Notification.PRIORITY_HIGH); b.setDefaults(Notification.DEFAULT_ALL); }
        try { nm(c).cancel(LAUF); nm(c).notify(ENDE, b.build()); } catch (Exception e) { }
    }

    @SuppressWarnings("deprecation")
    static void laufend(Context c, long ende, String titel, String text) {
        Notification.Builder b = bauer(c, "lauf")
            .setSmallIcon(R.drawable.ic_stat).setColor(0xFF11806A)
            .setContentTitle(titel).setContentText(text)
            .setOngoing(true).setOnlyAlertOnce(true).setContentIntent(oeffnen(c))
            .setWhen(ende).setShowWhen(true).setUsesChronometer(true);
        try { Notification.Builder.class.getMethod("setChronometerCountDown", boolean.class).invoke(b, true); } catch (Exception e) { }
        if (Build.VERSION.SDK_INT < 26) b.setPriority(Notification.PRIORITY_LOW);
        try { nm(c).notify(LAUF, b.build()); } catch (Exception e) { }
    }

    static PendingIntent wecker(Context c, String titel, String text) {
        Intent i = new Intent(c, Wecker.class).putExtra("t", titel).putExtra("x", text);
        return PendingIntent.getBroadcast(c, 7, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static void stellen(Context c, long ende, String titel, String text) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        PendingIntent pi = wecker(c, titel, text);
        boolean genau = true;
        if (Build.VERSION.SDK_INT >= 31) {
            try { genau = (Boolean) AlarmManager.class.getMethod("canScheduleExactAlarms").invoke(am); } catch (Exception e) { genau = false; }
        }
        try {
            if (genau) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, ende, pi);
            else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, ende, pi);
        } catch (Exception e) {
            try { am.set(AlarmManager.RTC_WAKEUP, ende, pi); } catch (Exception e2) { }
        }
    }

    static void wegStellen(Context c) {
        try { ((AlarmManager) c.getSystemService(Context.ALARM_SERVICE)).cancel(wecker(c, "", "")); } catch (Exception e) { }
    }
}
