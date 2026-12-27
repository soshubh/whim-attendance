package online.whimsaas.attendance;

import java.util.ArrayList;
import java.util.concurrent.*;
import android.app.Dialog;
import android.content.SharedPreferences;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.location.Address;
import android.location.Geocoder;
import android.os.Bundle;
import android.view.*;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.*;
import org.osmdroid.config.Configuration;
import org.osmdroid.events.*;
import org.osmdroid.tileprovider.tilesource.XYTileSource;
import org.osmdroid.util.GeoPoint;
import org.osmdroid.views.MapView;
import org.osmdroid.views.Projection;
import org.osmdroid.views.overlay.Overlay;
import java.io.File;
import java.util.List;
import static online.whimsaas.attendance.MainActivity.*;

final class OfficeMap extends Dialog {
    private final MainActivity screen;
    private MapView map;
    private Button save, search;
    private TextView hint;
    private AutoCompleteTextView address;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private Future<?> pending;
    private int revision;
    private final Runnable lookup = this::searchAddress;
    private int radius;


    OfficeMap(MainActivity screen) {
        super(screen, android.R.style.Theme_Material_Light_NoActionBar);
        this.screen = screen;
    }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        SharedPreferences p = OfficeFence.prefs(screen);
        radius = p.getInt("radius",150);
        boolean saved = p.contains("lat");
        File base = new File(screen.getCacheDir(),"office-map");
        Configuration.getInstance().setOsmdroidBasePath(base);
        Configuration.getInstance().setOsmdroidTileCache(new File(base,"tiles"));
        Configuration.getInstance().setUserAgentValue("WHIMAttendance/"+BuildConfig.VERSION_NAME+" (+https://attendance.whimsaas.online)");
        LinearLayout root = screen.column(0);
        root.setBackgroundColor(WHITE);
        root.setOnApplyWindowInsetsListener((v,i)->{
            v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());
            return i.consumeSystemWindowInsets();
        });
        LinearLayout header = screen.column(GAP);
        screen.text(header,"Pin your office",22,true);
        LinearLayout bar = screen.column(0);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        address = new AutoCompleteTextView(screen) {
            @Override protected void performFiltering(CharSequence text, int keyCode) {
                // Geocoder supplies the matches, including non-prefix matches.
            }
        };
        address.setThreshold(1);
        address.setTextColor(INK);
        address.setHintTextColor(MUTED);
        address.setHint("Office address or area");
        address.setSingleLine(true);
        address.setTextSize(16);
        address.setImeOptions(EditorInfo.IME_ACTION_SEARCH);
        address.setOnEditorActionListener((v,action,event)->{
            if(action != EditorInfo.IME_ACTION_SEARCH)return false;
            search.performClick();
            return true;
        });
        bar.addView(address,new LinearLayout.LayoutParams(0,-2,1));
        search = screen.button("Search",false,v->searchAddress());
        bar.addView(search);
        screen.add(header,bar,8);
        root.addView(header);

        FrameLayout frame = new FrameLayout(screen);
        map = new MapView(screen);
        map.setTileSource(new XYTileSource("WHIM-OSM",0,19,256,".png",
            new String[]{"https://tile.openstreetmap.org/"}));
        map.setMultiTouchControls(true);
        map.setMinZoomLevel(2.0);
        map.setVerticalMapRepetitionEnabled(false);
        map.getController().setZoom(saved ? 16.0 : 4.0);
        map.getController().setCenter(saved
            ? new GeoPoint(Double.parseDouble(p.getString("lat","0")),Double.parseDouble(p.getString("lng","0")))
            : new GeoPoint(22.5,79.0));
        map.getOverlays().add(new Pin());
        frame.addView(map);
        TextView credit = new TextView(screen);
        credit.setText("© OpenStreetMap contributors");
        credit.setTextSize(11);
        credit.setTextColor(INK);
        credit.setBackgroundColor(WHITE);
        credit.setPadding(8,4,8,4);
        credit.setOnClickListener(v->{
            android.content.Intent intent = new android.content.Intent(android.content.Intent.ACTION_VIEW,
                android.net.Uri.parse("https://www.openstreetmap.org/copyright"));
            try { screen.startActivity(intent); } catch(android.content.ActivityNotFoundException ignored) {}
        });
        frame.addView(credit,new FrameLayout.LayoutParams(-2,-2,Gravity.BOTTOM|Gravity.START));
        root.addView(frame,new LinearLayout.LayoutParams(-1,0,1));

        LinearLayout footer = screen.column(GAP);
        hint = screen.text(footer,"",14,false);
        LinearLayout actions = screen.column(0);
        actions.setOrientation(LinearLayout.HORIZONTAL);
        actions.addView(screen.button("Cancel",false,v->dismiss()),new LinearLayout.LayoutParams(0,-2,1));
        save = screen.button("Save office",true,v->{
            if(map.getZoomLevelDouble()<15)return;
            map.getController().stopPanning();
            GeoPoint point = map.getProjection().getCurrentCenter();
            screen.savePosition(point.getLatitude(),point.getLongitude());
            screen.locationStatus("Office pin saved",false);
            dismiss();
        });
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(0,-2,2);
        params.leftMargin=screen.dp(8);
        actions.addView(save,params);
        screen.add(footer,actions,GAP);
        root.addView(footer);
        map.addMapListener(new MapListener(){
            public boolean onZoom(ZoomEvent event){ update(event.getZoomLevel()>=15);return false; }
            public boolean onScroll(ScrollEvent event){ return false; }
        });
        // setSingleLine can synchronously dispatch text changes. Install the
        // listener only once map, hint and save are all initialized.
        address.addTextChangedListener(new android.text.TextWatcher() {
            public void beforeTextChanged(CharSequence s,int start,int count,int after) {}
            public void onTextChanged(CharSequence s,int start,int before,int count) {}
            public void afterTextChanged(android.text.Editable text) {
                cancelSearch();
                update(map.getZoomLevelDouble()>=15);
                if (!address.isPerformingCompletion() && text.toString().trim().length()>=3)
                    address.postDelayed(lookup,500);
            }
        });
        update(saved);
        setContentView(root);
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_HIDDEN |
            WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
    }

    private void update(boolean close) {

        save.setEnabled(close);
        save.setAlpha(close?1f:0.45f);
        hint.setText(close ? "Tap or drag the map to position the pin · "+radius+" m radius"
            : "Search or tap the map to zoom in before saving.");
    }

    private void focus(GeoPoint point) {
        map.getController().stopPanning();
        map.getController().setCenter(point);
        map.getController().setZoom(Math.max(16.0,map.getZoomLevelDouble()));
        update(true);
    }

    private void cancelSearch() {
        revision++;
        address.removeCallbacks(lookup);
        if (pending!=null) pending.cancel(true);
        address.dismissDropDown();
    }

    @SuppressWarnings("deprecation")
    private void searchAddress() {
        cancelSearch();
        String query = address.getText().toString().trim();
        if (query.isEmpty()) { address.setError("Enter an address or area"); return; }
        address.requestFocus();
        int request = revision;
        hint.setText("Searching for places…");
        pending = worker.submit(()->{
            try {
                List<Address> results = new Geocoder(screen).getFromLocationName(query,5);
                screen.runOnUiThread(()->showPlaces(request,results));
            } catch (java.io.IOException | RuntimeException e) {
                screen.runOnUiThread(()->showPlaces(request,null));
            }
        });
    }

    private void showPlaces(int request,List<Address> results) {
        if (request!=revision || !isShowing() || screen.isDestroyed()) return;
        ArrayList<String> labels = new ArrayList<>();
        ArrayList<GeoPoint> points = new ArrayList<>();
        if (results!=null) for (Address place : results) {
            if (!place.hasLatitude() || !place.hasLongitude()) continue;
            String label = place.getAddressLine(0);
            if (label==null || label.trim().isEmpty()) label=place.getFeatureName();
            if (label==null || label.trim().isEmpty() || labels.contains(label)) continue;
            labels.add(label);
            points.add(new GeoPoint(place.getLatitude(),place.getLongitude()));
        }
        if (labels.isEmpty()) {
            hint.setText(results==null ? "Search unavailable. Move the pin manually."
                : "No matches. Add a city or move the pin manually.");
            return;
        }
        update(map.getZoomLevelDouble()>=15);
        if (!address.hasFocus()) return;
        address.setAdapter(new ArrayAdapter<>(screen,android.R.layout.simple_dropdown_item_1line,labels));
        address.setOnItemClickListener((parent,row,index,id)->{
            screen.getSystemService(InputMethodManager.class).hideSoftInputFromWindow(address.getWindowToken(),0);
            focus(points.get(index));
        });
        address.showDropDown();
    }

    private final class Pin extends Overlay {
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Path tip = new Path();
        @Override public boolean onSingleTapConfirmed(MotionEvent e,MapView view) {
            GeoPoint point=(GeoPoint)view.getProjection().fromPixels((int)e.getX(),(int)e.getY());
            if(view.getZoomLevelDouble()<12){
                view.getController().setCenter(point);
                view.getController().setZoom(view.getZoomLevelDouble()+4);
            }else focus(point);
            return true;
        }
        @Override public void draw(Canvas canvas, Projection projection) {
            float x=projection.getScreenCenterX(), y=projection.getScreenCenterY();
            float r=projection.metersToPixels(radius);
            paint.setStyle(Paint.Style.FILL);
            paint.setColor(ORANGE);
            paint.setAlpha(40);
            canvas.drawCircle(x,y,r,paint);
            paint.setAlpha(255);
            paint.setStrokeWidth(screen.dp(2));
            paint.setStyle(Paint.Style.STROKE);
            canvas.drawCircle(x,y,r,paint);
            paint.setStyle(Paint.Style.FILL);
            float size=screen.dp(14);
            tip.reset();tip.moveTo(x,y);tip.lineTo(x-size*0.9f,y-size*1.55f);
            tip.lineTo(x+size*0.9f,y-size*1.55f);tip.close();
            canvas.drawPath(tip,paint);
            canvas.drawCircle(x,y-2*size,size,paint);
            paint.setColor(WHITE);
            canvas.drawCircle(x,y-2*size,size*0.4f,paint);
        }
    }
    @Override protected void onStart(){super.onStart();map.onResume();}
    @Override protected void onStop(){map.onPause();super.onStop();}
    @Override public void dismiss(){if(address!=null)cancelSearch();worker.shutdownNow();super.dismiss();if(map!=null)map.onDetach();}
}
