package org.kiterelay.field;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.*;
import android.os.*;
import android.text.*;
import android.text.format.DateFormat;
import android.view.*;
import android.widget.*;
import java.util.*;

public final class MainActivity extends Activity {
    private final Handler handler=new Handler(Looper.getMainLooper());
    private EditText url, user, password;
    private CheckBox consent;
    private Button action;
    private TextView state;
    private LinearLayout form, panel;
    private boolean resumed, permissionReady;

    private int dp(int n) { return Math.round(n*getResources().getDisplayMetrics().density); }

    private TextView text(LinearLayout parent, String value,int size,boolean bold) {
        TextView v=new TextView(this);
        v.setText(value); v.setTextSize(size);
        v.setTextColor(Color.rgb(25,43,78));
        if (bold) v.setTypeface(Typeface.DEFAULT_BOLD);
        v.setPadding(0,dp(6),0,dp(6));
        parent.addView(v);
        return v;
    }

    private EditText field(int hint,int type) {
        EditText input=new EditText(this);
        input.setHint(hint); input.setInputType(type);
        input.setSingleLine(); input.setSaveEnabled(false);
        input.setTextColor(Color.rgb(20,37,66));
        input.setHintTextColor(Color.rgb(74,87,105));
        input.setMinHeight(dp(52)); form.addView(input); return input;
    }

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        NotificationManager nm=getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(ShiftService.CHANNEL,getString(R.string.channel),NotificationManager.IMPORTANCE_DEFAULT));
        ScrollView scroll=new ScrollView(this);
        scroll.setBackgroundColor(Color.rgb(248,248,243));
        panel=new LinearLayout(this); panel.setOrientation(LinearLayout.VERTICAL);
        scroll.addView(panel);
        panel.setPadding(dp(24),dp(44),dp(24),dp(40));
        if (Build.VERSION.SDK_INT>=30) scroll.setOnApplyWindowInsetsListener((v,i)->{
            Insets b=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.ime());
            v.setPadding(b.left,b.top,b.right,b.bottom); return i;
        });
        TextView brand=text(panel,"KiteRelay",18,true);
        brand.setCompoundDrawablesWithIntrinsicBounds(R.drawable.kite,0,0,0);
        brand.setCompoundDrawablePadding(dp(8)); brand.setGravity(Gravity.CENTER_VERTICAL);
        text(panel,getString(R.string.title),27,true);
        state=text(panel,"",17,true);
        form=new LinearLayout(this); form.setOrientation(LinearLayout.VERTICAL); panel.addView(form);
        url=field(R.string.origin,InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_URI);
        user=field(R.string.name,InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        password=field(R.string.pw,InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD);
        password.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        text(form,getString(R.string.info),14,false);
        text(panel,getString(R.string.how),16,false);
        consent=new CheckBox(this); consent.setText(R.string.consent); consent.setTextSize(16);
        consent.setSaveEnabled(false); consent.setMinHeight(dp(60)); panel.addView(consent);
        action=new Button(this); action.setTextColor(Color.WHITE); action.setAllCaps(false);
        action.setMinHeight(dp(56)); action.setTextSize(17);
        action.setOnClickListener(v->{
            if (running()) ShiftService.stopShift();
            else begin();
            draw();
        });
        panel.addView(action);
        consent.setOnCheckedChangeListener((b,on)->draw());
        setContentView(scroll);
    }

    private boolean running() { return ShiftService.active!=null || ShiftService.pending!=null; }

    private void begin() {
        if (!resumed || !consent.isChecked() || running()) return;
        Gateway gateway;
        String name=user.getText().toString().trim().toLowerCase(Locale.ROOT);
        try {
            gateway=new Gateway(url.getText().toString());
            if (!(name.equals("asha") || name.equals("dev")) || password.length()==0) throw new IllegalArgumentException();
        } catch (IllegalArgumentException e) { ShiftService.status=R.string.invalid; return; }
        ArrayList<String> ask=new ArrayList<>();
        if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)!=PackageManager.PERMISSION_GRANTED) {
            ask.add(Manifest.permission.ACCESS_COARSE_LOCATION);
            ask.add(Manifest.permission.ACCESS_FINE_LOCATION);
        }
        if (Build.VERSION.SDK_INT>=33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)
            ask.add(Manifest.permission.POST_NOTIFICATIONS);
        if (!ask.isEmpty()) { requestPermissions(ask.toArray(new String[0]),5); return; }
        consent.setChecked(false);
        if (!ShiftService.allowed(this)) { ShiftService.status=R.string.settings; return; }
        ShiftService.pending=new ShiftService.Request(gateway,name,password.getText().toString());
        password.setText("");
        ShiftService.status=R.string.connecting;
        try { startForegroundService(new Intent(this,ShiftService.class)); }
        catch (RuntimeException e) { ShiftService.pending=null; ShiftService.status=R.string.settings; }
    }

    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results) {
        super.onRequestPermissionsResult(code,permissions,results);
        if (code!=5) return;
        if (results.length==0 || !ShiftService.allowed(this)) {
            consent.setChecked(false); ShiftService.status=R.string.settings;
        } else if (resumed) begin();
        else permissionReady=true;
    }

    private String time(long value) { return DateFormat.getTimeFormat(this).format(new Date(value)); }

    private void draw() {
        boolean on=running();
        String msg=getString(ShiftService.status);
        if (ShiftService.active!=null) {
            msg+="\n"+getString(R.string.until,time(ShiftService.endWall));
            if (ShiftService.lastSent>0) msg+="\n"+getString(R.string.sent,time(ShiftService.lastSent));
        }
        state.setText(msg);
        form.setVisibility(on?View.GONE:View.VISIBLE);
        consent.setVisibility(on?View.GONE:View.VISIBLE);
        action.setEnabled(on || consent.isChecked());
        action.setText(on?R.string.stop:R.string.start);
        action.setBackgroundColor(on?0xff9a3425:action.isEnabled()?0xff1d439c:0xff626f83);
    }

    private void refresh() { draw(); handler.postDelayed(this::refresh,1000); }
    @Override protected void onResume() {
        super.onResume(); resumed=true;
        if (permissionReady) { permissionReady=false; begin(); }
        refresh();
    }
    @Override protected void onPause() {
        resumed=false; handler.removeCallbacksAndMessages(null); super.onPause();
    }
}
