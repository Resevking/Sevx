package app.arbora;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/** Benachrichtigungen: laufender Timer (mit Countdown) und „Baum fertig“ per Wecker – auch wenn die App zu ist. */
final class Melder {
    static final int LAUF = 1, ENDE = 2;
    static volatile boolean vorne = false;
    /** Hat der Wecker „Geschafft!“ für die laufende Runde schon gemeldet? Verhindert doppelte Meldungen. */
    static volatile boolean endeGemeldet = false;
    /** Zuletzt geplante Runde, um die laufende Anzeige nach erteilter Erlaubnis neu zu zeigen. */
    static volatile long planEnde = 0;
    static volatile String planTitel = "", planText = "";

    private Melder() { }

    static NotificationManager nm(Context c) { return (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE); }

    static void kanaele(Context c) {
        NotificationManager m = nm(c);
        NotificationChannel fertig = new NotificationChannel("fokus", "Baum fertig und Warnungen", NotificationManager.IMPORTANCE_HIGH);
        fertig.setDescription("Meldet, wenn dein Baum ausgewachsen ist, und warnt im strengen Modus.");
        NotificationChannel lauf = new NotificationChannel("lauf", "Laufender Timer", NotificationManager.IMPORTANCE_LOW);
        lauf.setDescription("Zeigt die verbleibende Zeit, solange ein Baum wächst.");
        lauf.setShowBadge(false);
        m.createNotificationChannel(fertig);
        m.createNotificationChannel(lauf);
    }

    static PendingIntent oeffnen(Context c) {
        Intent i = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static void melden(Context c, String titel, String text) {
        kanaele(c);
        Notification n = new Notification.Builder(c, "fokus")
            .setSmallIcon(R.drawable.ic_stat).setColor(0xFF11806A)
            .setContentTitle(titel).setContentText(text)
            .setStyle(new Notification.BigTextStyle().bigText(text))
            .setAutoCancel(true).setContentIntent(oeffnen(c))
            .setCategory(Notification.CATEGORY_REMINDER)
            .build();
        try { nm(c).cancel(LAUF); nm(c).notify(ENDE, n); } catch (SecurityException e) { }
    }

    static void laufend(Context c, long ende, String titel, String text) {
        kanaele(c);
        Notification n = new Notification.Builder(c, "lauf")
            .setSmallIcon(R.drawable.ic_stat).setColor(0xFF11806A)
            .setContentTitle(titel).setContentText(text)
            .setOngoing(true).setOnlyAlertOnce(true).setContentIntent(oeffnen(c))
            .setWhen(ende).setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(true)
            .setCategory(Notification.CATEGORY_PROGRESS)
            .setTimeoutAfter(Math.max(0, ende - System.currentTimeMillis()) + 60000)
            .build();
        try { nm(c).notify(LAUF, n); } catch (SecurityException e) { }
    }

    static PendingIntent wecker(Context c, String titel, String text) {
        Intent i = new Intent(c, Wecker.class).putExtra("t", titel).putExtra("x", text);
        return PendingIntent.getBroadcast(c, 7, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static void stellen(Context c, long ende, String titel, String text) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        PendingIntent pi = wecker(c, titel, text);
        boolean genau = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
        try {
            if (genau) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, ende, pi);
            else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, ende, pi);
        } catch (SecurityException e) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, ende, pi);
        }
    }

    /** Dürfen Meldungen erscheinen (App-Benachrichtigungen an, Kanal „fokus“ nicht stumm)? */
    static boolean erlaubt(Context c) {
        NotificationManager m = nm(c);
        if (!m.areNotificationsEnabled()) return false;
        NotificationChannel k = m.getNotificationChannel("fokus");
        return k == null || k.getImportance() != NotificationManager.IMPORTANCE_NONE;
    }

    static void wegStellen(Context c) {
        ((AlarmManager) c.getSystemService(Context.ALARM_SERVICE)).cancel(wecker(c, "", ""));
    }
}
