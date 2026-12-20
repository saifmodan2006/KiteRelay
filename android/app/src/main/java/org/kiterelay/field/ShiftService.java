package org.kiterelay.field;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.*;
import android.location.*;
import android.os.*;
import android.text.format.DateFormat;
import java.util.Date;
import java.util.concurrent.*;

public final class ShiftService extends Service implements LocationListener {
    static final String CHANNEL = "location";
    static final String STOP = "org.kiterelay.field.STOP";
    static final long HOUR = 3600000;
    private static final int NOTICE = 14;
    // All lifecycle and location callbacks run on the main thread. Nothing persists across process death.
    static ShiftService active;
    static int status = R.string.off;
    static long endWall, lastSent;
    static class Request {
        final Gateway gateway;
        final String name, password;
        Request(Gateway g,String n,String p) { gateway=g; name=n; password=p; }
    }
    static Request pending;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private Gateway gateway;
    private LocationManager gps;
    private long deadline, started, lastAttempt;
    private boolean busy;

    static boolean allowed(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        NotificationChannel channel = nm.getNotificationChannel(CHANNEL);
        return c.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED
            && nm.areNotificationsEnabled() && channel!=null && channel.getImportance()>=NotificationManager.IMPORTANCE_LOW
            && c.getSystemService(LocationManager.class).isProviderEnabled(LocationManager.GPS_PROVIDER);
    }

    static void stopShift() {
        pending = null;
        if (active != null) active.finish(R.string.off);
        else status = R.string.off;
    }

    private Notification notification() {
        int flags = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent open = PendingIntent.getActivity(this,0,new Intent(this,MainActivity.class),flags);
        PendingIntent stop = PendingIntent.getService(this,1,new Intent(this,ShiftService.class).setAction(STOP),flags);
        return new Notification.Builder(this,CHANNEL)
            .setContentTitle("KiteRelay · " + getString(status))
            .setContentText(getString(R.string.until,DateFormat.getTimeFormat(this).format(new Date(endWall))))
            .setSmallIcon(R.drawable.kite).setOngoing(true).setOnlyAlertOnce(true)
            .setContentIntent(open).setVisibility(Notification.VISIBILITY_PUBLIC)
            .setDeleteIntent(stop)
            .addAction(new Notification.Action.Builder(null,getString(R.string.stop),stop).build()).build();
    }

    @Override public int onStartCommand(Intent intent,int flags,int id) {
        if (intent==null || STOP.equals(intent.getAction())) {
            stopShift(); stopSelf(); return START_NOT_STICKY;
        }
        if (active!=null) return START_NOT_STICKY;
        Request request = pending;
        pending = null;
        if (request==null || !allowed(this)) {
            status=R.string.settings; stopSelf(); return START_NOT_STICKY;
        }
        active=this;
        gateway=request.gateway;
        started=SystemClock.elapsedRealtime();
        deadline=started+HOUR;
        endWall=System.currentTimeMillis()+HOUR;
        lastSent=0;
        status=R.string.connecting;
        try {
            startForeground(NOTICE,notification(),ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
        } catch (RuntimeException e) {
            finish(R.string.settings); return START_NOT_STICKY;
        }
        main.post(this::check);
        io.execute(()->{
            try {
                gateway.begin(request.name,request.password);
                main.post(this::listen);
            } catch (Exception e) { main.post(()->finish(R.string.failed)); }
        });
        return START_NOT_STICKY;
    }

    private boolean authorized() {
        if (active!=this) return false;
        if (SystemClock.elapsedRealtime()>=deadline) finish(R.string.expired);
        else if (!allowed(this)) finish(R.string.settings);
        return active==this;
    }

    private void check() {
        if (authorized()) main.postDelayed(this::check,3000);
    }

    private void update(int label) {
        status=label;
        getSystemService(NotificationManager.class).notify(NOTICE,notification());
    }

    private void listen() {
        if (!authorized()) return;
        gps=getSystemService(LocationManager.class);
        try {
            gps.requestLocationUpdates(LocationManager.GPS_PROVIDER,10000L,0,this,Looper.getMainLooper());
            update(R.string.waiting);
        } catch (RuntimeException e) { finish(R.string.settings); }
    }

    @Override public void onLocationChanged(Location fix) {
        if (!authorized() || busy) return;
        long now=SystemClock.elapsedRealtime();
        long acquired=fix.getElapsedRealtimeNanos()/1000000L;
        if (acquired<started || now-acquired>14000 || now-lastAttempt<5500
            || !fix.hasAccuracy() || fix.getAccuracy()<=0 || fix.getAccuracy()>250) return;
        lastAttempt=now;
        busy=true;
        io.execute(()->{
            try {
                if (SystemClock.elapsedRealtime()>=deadline) { main.post(()->finish(R.string.expired)); return; }
                gateway.send(fix.getLongitude(),fix.getLatitude(),fix.getAccuracy(),fix.getTime());
                main.post(()->{
                    busy=false;
                    if (!authorized()) return;
                    lastSent=System.currentTimeMillis();
                    if (status!=R.string.live) update(R.string.live);
                });
            } catch (Exception e) { main.post(()->finish(R.string.failed)); }
        });
    }

    private void finish(int reason) {
        if (active!=this) return;
        active=null;
        status=reason;
        main.removeCallbacksAndMessages(null);
        if (gps!=null) gps.removeUpdates(this);
        gateway.cancel();
        io.execute(gateway::withdraw);
        io.shutdown();
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    @Override public void onTaskRemoved(Intent intent) { finish(R.string.off); }
    @Override public void onDestroy() { finish(R.string.off); super.onDestroy(); }
    @Override public void onProviderDisabled(String provider) { finish(R.string.settings); }
    @Override public void onProviderEnabled(String provider) {}
    @Override public void onStatusChanged(String provider,int s,Bundle b) {}
    @Override public IBinder onBind(Intent i) { return null; }
}
