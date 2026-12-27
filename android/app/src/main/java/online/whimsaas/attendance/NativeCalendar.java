package online.whimsaas.attendance;

import android.app.*;
import android.graphics.*;
import android.graphics.drawable.*;
import android.text.*;
import android.view.*;
import android.widget.*;
import java.time.*;
import java.time.format.*;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;
import static online.whimsaas.attendance.MainActivity.*;

final class NativeCalendar {
    final MainActivity a;
    final DesignFeed feed;
    JSONObject layout=new JSONObject();
    final LinearLayout view;
    final ExecutorService io=Executors.newSingleThreadExecutor();
    final ZoneId zone=ZoneId.of("Asia/Kolkata");
    final Map<LocalDate,List<JSONObject>> days=new TreeMap<>();
    LocalDate focus=LocalDate.now(zone);
    String name="",range="Month",filter="All";
    boolean activity,oldest,ready;
    JSONObject theme=new JSONObject(),design=new JSONObject(),fx=new JSONObject();
    JSONArray rules=new JSONArray();
    int gap=16,radius=4,field=40,chip=16,generation;
    final String[] types={"IN","OUT","LEAVE","WFH"};
    final String[] labels={"Check-in","Check-out","Leave","Work from home"};
    final String[] categories={"Casual Leave","Sick Leave","Earned Leave","Public Holidays","Weekly Off","Other"};
    NativeCalendar(MainActivity parent){
        a=parent; view=a.column(0); feed=new DesignFeed(this); palette(new JSONObject());
    }
    final ExecutorService preferences=Executors.newSingleThreadExecutor();
    boolean authenticated, settingsReady, refreshing, failed;
    String loadedPeriod="";
    int preferenceRequest;
    void close(){view.removeCallbacks(tick);feed.close();generation++;io.shutdownNow();preferences.shutdownNow();}
    interface Work { JSONObject run() throws Exception; }
    interface Done { void accept(JSONObject value) throws Exception; }
    void run(Work task,Done done){
        int id=++generation;
        io.execute(()->{
            try{
                JSONObject result=task.run();
                a.runOnUiThread(()->{
                    if(a.isDestroyed()||id!=generation)return;
                    try{done.accept(result);}catch(Exception e){a.message("Could not display account data");}
                });
            }catch(Exception e){
                a.runOnUiThread(()->{
                    if(a.isDestroyed()||id!=generation)return;
                    if(posting){posting=false;render();}
                    if(e instanceof Account.SignedOut){a.expired();return;}
                    a.message(e instanceof JSONException?"Update the WHIM server and try again.":String.valueOf(e.getMessage()));
                    if(refreshing || !ready && !Account.cookie().isEmpty()){
                        refreshing=false;failed=true;render();
                    }
                });
            }
        });
    }
    JSONObject get(String path)throws Exception{return Account.request("/api/"+path,"GET",null);}
    void logout(){
        retryAt=0;
        String session=Account.cookie();
        io.execute(()->{try{Account.send("/logout","GET",null,session);}catch(Exception ignored){}});
        a.expired();
    }
    void clear(){view.setEnabled(true);view.removeAllViews();view.setPadding(0,0,0,0);}
    int dp(int n){return a.dp(n);}
    LinearLayout row(LinearLayout parent,int height){
        LinearLayout r=a.column(0);r.setOrientation(LinearLayout.HORIZONTAL);r.setGravity(Gravity.CENTER_VERTICAL);
        parent.addView(r,-1,dp(height));return r;
    }
    TextView label(LinearLayout parent,String value,int size,int width,Runnable tap){
        TextView t=new TextView(a);t.setText(value);t.setTextColor(INK);t.setTextSize(size);
        t.setTypeface(a.face);t.setGravity(Gravity.CENTER);t.setSingleLine();t.setEllipsize(TextUtils.TruncateAt.END);
        if(tap!=null){t.setOnClickListener(v->tap.run());t.setFocusable(true);t.setBackground(a.surface(PAPER,radius));}
        parent.addView(t,new LinearLayout.LayoutParams(width==0?0:dp(width),-1,width==0?1:0));return t;
    }
    void title(LinearLayout p,String s){a.text(p,s,22,true);}
    void action(LinearLayout p,String s,Runnable tap){a.add(p,a.button(s,true,v->tap.run()),gap);}
    EditText input(LinearLayout p,String hint,int type){
        EditText e=new EditText(a);e.setHint(hint);e.setTextColor(INK);e.setHintTextColor(MUTED);
        e.setTypeface(a.face);e.setSingleLine();e.setInputType(type);e.setBackground(a.surface(PAPER,radius));
        e.setPadding(dp(12),dp(12),dp(12),dp(12));a.add(p,e,12);return e;
    }
    boolean submitting;
    long retryAt;
    void countdown(Button button,String title){
        if(!button.isAttachedToWindow())return;
        long seconds=(retryAt-System.currentTimeMillis()+999)/1000;
        button.setEnabled(!submitting && seconds<=0);
        button.setAlpha(button.isEnabled()?1f:.6f);
        button.setText(seconds>0?title+" in "+seconds+"s":title);
        if(seconds>0)button.postDelayed(()->countdown(button,title),1000);
    }
    void login(String email,boolean profile){
        clear();a.nav.setVisibility(View.GONE);
        ScrollView scroll=new ScrollView(a);
        scroll.setFillViewport(true);
        view.addView(scroll,-1,-1);
        LinearLayout form=a.column(gap);
        form.setGravity(Gravity.CENTER);
        scroll.addView(form,-1,-2);
        boolean code=!email.isEmpty();
        a.text(form,profile?"Your name":code?"Check your email":"Sign in to WHIM",24,true).setGravity(Gravity.CENTER);
        a.text(form,profile?"How should we address you?":code?"Enter the six-digit code sent to "+email:"Get a sign-in code by email.",14,false).setGravity(Gravity.CENTER);
        EditText value=input(form,profile?"Full name":code?"Code":"Email",profile?1:code?2:33);
        value.setGravity(Gravity.CENTER);
        if(code)value.setFilters(new InputFilter[]{new InputFilter.LengthFilter(6)});
        TextView error=a.text(form,"",14,false);
        error.setGravity(Gravity.CENTER);error.setVisibility(View.GONE);
        error.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        String title=profile?"Continue":code?"Sign in":"Send code";
        Button submit=a.button(title,true,null);
        a.add(form,submit,gap);
        Button resend=a.button("Resend code",false,null);
        Button change=a.button("Use another email",false,v->{if(!submitting)logout();});
        if(code){
            a.add(form,resend,8);
            retryAt=Math.max(retryAt,Account.retryAt());
            resend.post(()->countdown(resend,"Resend code"));
        }
        if(code||profile)a.add(form,change,8);
        View.OnClickListener send=clicked->{
            if(submitting)return;
            boolean sending=!profile && (!code || clicked==resend);
            String text=value.getText().toString().trim();
            String address=code?email:text.toLowerCase(Locale.ROOT);
            if(!profile && !code && address.equals(Account.pendingEmail())){login(address,false);return;}
            if(sending && System.currentTimeMillis()<retryAt)return;
            if(sending && !android.util.Patterns.EMAIL_ADDRESS.matcher(address).matches()){
                value.setError("Enter a valid email");return;
            }
            if(!sending && (profile?text.isEmpty():!text.matches("[0-9]{6}"))){
                value.setError(profile?"Enter your name":"Enter all six digits");return;
            }
            submitting=true;
            error.setVisibility(View.GONE);
            submit.setEnabled(false);resend.setEnabled(false);change.setEnabled(false);value.setEnabled(false);
            submit.setText(sending?"Sending…":profile?"Saving…":"Verifying…");
            io.execute(()->{
                Exception failure=null;
                try{
                    if(profile)Account.request("/api/get-access/profile","POST",new JSONObject().put("fullName",text));
                    else{
                        JSONObject payload=new JSONObject().put("email",address);
                        if(!sending)payload.put("token",text);
                        Account.request("/api/get-access/code","POST",payload);
                    }
                }catch(Exception e){failure=e;}
                Exception problem=failure;
                a.runOnUiThread(()->{
                    if(a.isDestroyed())return;
                    submitting=false;
                    if(problem==null){if(sending)login(address,false);else start();return;}
                    if(problem instanceof Account.SignedOut){a.expired();return;}
                    submit.setText(title);submit.setEnabled(true);change.setEnabled(true);value.setEnabled(true);
                    if(problem instanceof Account.Cooldown){
                        retryAt=System.currentTimeMillis()+1000L*((Account.Cooldown)problem).seconds;
                        if(!code)countdown(submit,title);
                    }
                    if(code)countdown(resend,"Resend code");
                    error.setText(problem instanceof Account.Cooldown?
                        (code?"Use the code already sent or wait to resend.":"Please wait before requesting another code."):
                        problem instanceof JSONException?"Unexpected sign-in response. Please try again.":problem.getMessage());
                    error.setVisibility(View.VISIBLE);
                });
            });
        };
        submit.setOnClickListener(send);resend.setOnClickListener(send);
        value.setImeOptions(android.view.inputmethod.EditorInfo.IME_ACTION_DONE);
        value.setOnEditorActionListener((v,id,event)->{
            if(id!=android.view.inputmethod.EditorInfo.IME_ACTION_DONE)return false;
            if(submit.isEnabled())submit.performClick();
            return true;
        });
    }
    void start(){
        if(authenticated && !Account.cookie().isEmpty()){
            if(!refreshing)load();
            return;
        }
        generation++;preferenceRequest++;
        authenticated=settingsReady=refreshing=failed=false;
        loadedPeriod="";rules=new JSONArray();
        ready=false;clear();a.nav.setVisibility(View.GONE);
        if(Account.cookie().isEmpty()){
            filter="All";today=true;activity=false;range="Month";focus=LocalDate.now(zone);
            days.clear();name="";palette(new JSONObject());login(Account.pendingEmail(),false);return;
        }
        render();

        run(()->get("get-access/state"),state->{
            if("name".equals(state.optString("next"))){login("",true);return;}
            if("admin".equals(state.optString("next"))){clear();title(view,"Use your attendance account");action(view,"Sign out",this::logout);return;}
            name=state.optString("fullName","WHIM");
            authenticated=true;
            a.nav.setVisibility(View.GONE);
            a.connect();
            sync();
        });
    }
    void resume(){if(authenticated && !refreshing)sync();}
    void sync(){
        if(!authenticated){start();return;}
        load();
        int request=++preferenceRequest;
        String session=Account.cookie();
        preferences.execute(()->{
            for(String path:new String[]{"appearance","settings/attendance"}){
                try{
                    JSONObject result=Account.send("/api/"+path,"GET",null,session);
                    a.runOnUiThread(()->{
                        if(a.isDestroyed() || request!=preferenceRequest || !session.equals(Account.cookie()))return;
                        if(path.equals("appearance"))palette(result);
                        else if(result.optJSONArray("recurringRules")!=null){
                            rules=result.optJSONArray("recurringRules");settingsReady=true;
                        }
                        if(view.getVisibility()==View.VISIBLE){a.tabs(false);render();}
                    });
                }catch(Exception error){
                    a.runOnUiThread(()->{
                        if(a.isDestroyed() || request!=preferenceRequest || !session.equals(Account.cookie()))return;
                        if(error instanceof Account.SignedOut)a.expired();
                        else a.message("Could not refresh "+(path.equals("appearance")?"appearance":"weekly settings"));
                    });
                }
            }
        });
    }
    void updateDesign(JSONObject next){
        if(next.toString().equals(design.toString()))return;
        palette(theme);
        if(!ready)return;
        if(view.getVisibility()==View.VISIBLE){a.tabs(false);render();}
        else {a.showOffice();a.refresh();}
    }
    void palette(JSONObject state){
        theme=state;
        design=feed.cached();
        if(design==null)design=state.optJSONObject("design");
        if(!DesignFeed.valid(design))design=new JSONObject();
        layout=design.optJSONObject("calendar");if(layout==null)layout=new JSONObject();
        JSONObject data=state.optJSONObject("appearance");if(data==null)data=new JSONObject();
        fx=data.optJSONObject("fx");if(fx==null)fx=design.optJSONObject("defaults");if(fx==null)fx=new JSONObject();
        String canvas=data.optString("canvas","Black"),font=data.optString("font","WHIM");
        JSONObject colors=design.optJSONObject("colors");
        if(colors!=null&&colors.has(canvas))canvas=colors.optJSONArray(canvas).optString(0);
        int paper=Color.parseColor(canvas.startsWith("#")?canvas:"#060606");
        int ink=Color.luminance(paper)>.179?Color.BLACK:Color.WHITE;
        Typeface face=Typeface.create(font.equals("Mono")?"monospace":font.equals("Georgia")||font.equals("Serif")?"serif":"sans-serif",Typeface.NORMAL);
        if(font.equals("WHIM"))face=a.getResources().getFont(R.font.whim);
        gap=design.optInt("spacing",16);radius=design.optInt("radius",4);
        field=design.optInt("fieldHeight",40);chip=design.optInt("chipHeight",16);
        texture(paper);
        a.applyPalette(paper,ink,(ink&0xffffff)|(fx.optInt("borders",20)*255/100<<24),face);
    }
    void texture(int paper){
        int noise=fx.optInt("noise",10), lines=fx.optInt("lines",0);
        Bitmap tile=Bitmap.createBitmap(96,96,Bitmap.Config.ARGB_8888);
        Random random=new Random(40);
        for(int y=0;y<96;y++)for(int x=0;x<96;x++){
            int alpha=y%4==0?lines*2:random.nextInt(noise*2+1);
            tile.setPixel(x,y,alpha<<24|(random.nextBoolean()?0xffffff:0));
        }
        BitmapDrawable grain=new BitmapDrawable(a.getResources(),tile);
        grain.setTileModeXY(Shader.TileMode.REPEAT,Shader.TileMode.REPEAT);
        view.setForeground(grain);
    }
    LocalDate week(){return focus.minusDays(focus.getDayOfWeek().getValue()%7);}
    void load(){
        if(today)focus=LocalDate.now(zone);
        LocalDate start=today?focus.minusDays(6):range.equals("Week")?week():focus.withDayOfMonth(1);
        LocalDate end=today?focus:range.equals("Week")?start.plusDays(6):start;
        String period=YearMonth.from(start)+"/"+YearMonth.from(end);
        if(!period.equals(loadedPeriod)){ready=false;days.clear();}
        failed=false;
        refreshing=authenticated;
        render();
        if(!authenticated)return;
        run(()->{
            JSONObject data=get("attendance?month="+YearMonth.from(start));
            if(!YearMonth.from(start).equals(YearMonth.from(end))){
                JSONArray extra=get("attendance?month="+YearMonth.from(end)).getJSONArray("logs");
                for(int i=0;i<extra.length();i++)data.getJSONArray("logs").put(extra.get(i));
            }
            return data;
        },result->{
            days.clear();JSONArray logs=result.getJSONArray("logs");
            for(int i=logs.length()-1;i>=0;i--){
                JSONObject log=logs.getJSONObject(i);
                if(log.optString("event_label").startsWith("AUTO_WEEKLY_OFF"))continue;
                LocalDate date=Instant.parse(log.getString("event_time")).atZone(zone).toLocalDate();
                days.computeIfAbsent(date,k->new ArrayList<>()).add(log);
            }
            loadedPeriod=period;refreshing=false;ready=true;render();
        });
    }
    boolean off(LocalDate d){
        for(int i=0;i<rules.length();i++){
            JSONObject rule=rules.optJSONObject(i);
            if(rule.optInt("weekday")!=d.getDayOfWeek().getValue()%7)continue;
            JSONArray weeks=rule.optJSONArray("weeks");
            for(int j=0;j<weeks.length();j++)if(weeks.optInt(j)==(d.getDayOfMonth()-1)/7+1)return true;
        }
        return false;
    }
    List<JSONObject> records(LocalDate d){
        List<JSONObject> list=new ArrayList<>(days.getOrDefault(d,Collections.emptyList()));
        if(off(d)&&list.stream().noneMatch(l->"Weekly Off".equals(l.optString("leave_category"))))list.add(new JSONObject());
        return list;
    }
    String type(JSONObject o){return o.optString("event_type","OFF");}
    String caption(JSONObject o,boolean shortForm){
        String t=type(o);
        if(t.equals("OFF")||"Weekly Off".equals(o.optString("leave_category")))return shortForm?"Weekly…":"Weekly Off";
        if(t.equals("LEAVE"))return shortForm?"Leave":o.optString("leave_category","Leave");
        if(t.equals("WFH"))return "WFH";
        String time=Instant.parse(o.optString("event_time")).atZone(zone).format(DateTimeFormatter.ofPattern("h:mma",Locale.US)).toLowerCase(Locale.US);
        return shortForm?time:(t.equals("IN")?"Check-in  ":"Check-out  ")+time;
    }
    int color(JSONObject o){
        int i=Arrays.asList(types).indexOf(type(o));
        if(i<0||"Weekly Off".equals(o.optString("leave_category")))return MUTED;
        JSONObject status=design.optJSONObject("status");
        String fallback=new String[]{"#00b843","#f87171","#dba400","#0062ff"}[i];
        return Color.parseColor(status==null?fallback:status.optString(new String[]{"present","departure","leave","remote"}[i],fallback));
    }
    String format(LocalDate d,String pattern){return d.format(DateTimeFormatter.ofPattern(pattern,Locale.US));}
    void move(int n){
        focus=range.equals("Year")?focus.plusYears(n):range.equals("Month")?focus.plusMonths(n):
            range.equals("Week")?focus.plusWeeks(n):focus.plusDays(n);
        load();
    }
    LinearLayout scroll(LinearLayout parent){
        ScrollView scroll=new ScrollView(a);scroll.setVerticalScrollBarEnabled(false);
        LinearLayout body=a.column(0);scroll.addView(body);
        parent.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));return body;
    }
    boolean today=true,posting;
    final int orange=0xffff640a;
    final Runnable tick=this::refreshClock;
    void refreshClock(){if(today&&authenticated&&view.isShown()){if(!focus.equals(LocalDate.now(zone))&&!posting)load();else render();}}
    class Hours {
        int total, since=-1;
        List<int[]> spans=new ArrayList<>();
        Hours(LocalDate date){
            int now=LocalTime.now(zone).toSecondOfDay()/60;
            boolean live=date.equals(LocalDate.now(zone));
            List<JSONObject> logs=records(date);
            logs.removeIf(o->!o.has("event_time")||!(type(o).equals("IN")||type(o).equals("OUT")));
            logs.sort(Comparator.comparing(o->Instant.parse(o.optString("event_time"))));
            for(JSONObject log:logs){
                int m=Instant.parse(log.optString("event_time")).atZone(zone).toLocalTime().toSecondOfDay()/60;
                if(live&&m>now)continue;
                if(type(log).equals("IN")){if(since<0)since=m;}
                else if(since>=0){spans.add(new int[]{since,m});total+=m-since;since=-1;}
            }
            if(live&&since>=0){spans.add(new int[]{since,now});total+=now-since;}
        }
        String shortTime(){return String.format(Locale.US,"%d:%02d",total/60,total%60);}
    }
    void account(){
        choose("Settings",new String[]{"Office setup","Weekly offs","Appearance","Refresh","Sign out"},s->{
            switch(s){
                case "Office setup":a.openOffice();break;
                case "Weekly offs":if(settingsReady)settings();else sync();break;
                case "Appearance":appearance();break;
                case "Refresh":sync();break;
                default:logout();
            }
        });
    }
    void monthCounts(LinearLayout parent){
        LinearLayout totals=row(parent,52);
        if(!layout.optBoolean("showSummary",true))totals.setVisibility(View.GONE);
        LocalDate currentDate=LocalDate.now(zone);
        String[] titles={"Present","Leave","Work from home"};
        for(int i=0;i<3;i++){
            int count=0;
            for(LocalDate d:days.keySet()){
                if(!YearMonth.from(d).equals(YearMonth.from(focus)))continue;
                if(YearMonth.from(focus).equals(YearMonth.from(currentDate)) && d.isAfter(currentDate))continue;
                for(JSONObject l:days.get(d)){
                    String t=type(l);
                    if(i==0&&(t.equals("IN")||t.equals("OUT"))||i==1&&t.equals("LEAVE")&&!"Weekly Off".equals(l.optString("leave_category"))||i==2&&t.equals("WFH")){
                        count++;break;
                    }
                }
            }
            TextView stat=label(totals,titles[i]+"\n"+(ready?count+(count==1?" day":" days"):"…"),11,0,null);
            stat.setSingleLine(false);stat.setGravity(Gravity.CENTER);stat.setBackground(a.surface(PAPER,radius));
            android.text.SpannableString text=new android.text.SpannableString(stat.getText());
            text.setSpan(new android.text.style.RelativeSizeSpan(1.35f),titles[i].length()+1,text.length(),33);
            stat.setText(text);
        }
    }
    String clockLabel(int minute){
        return LocalTime.ofSecondOfDay(minute*60L).format(DateTimeFormatter.ofPattern("h:mm a",Locale.US));
    }
    void todayView(){
        LocalDate date=LocalDate.now(zone);
        Hours h=new Hours(date);
        boolean active=h.since>=0;
        LinearLayout body=scroll(view);
        body.setPadding(dp(gap),dp(gap),dp(gap),0);
        int minutes=0, starts=0, ends=0, completed=0;
        for(LocalDate d=date.withDayOfMonth(1);!d.isAfter(date);d=d.plusDays(1)){
            Hours work=d.equals(date)?h:new Hours(d);
            minutes+=work.total;
            if(work.total>0 && work.since<0){
                starts+=work.spans.get(0)[0];
                ends+=work.spans.get(work.spans.size()-1)[1];
                completed++;
            }
        }
        a.text(body,"Hours worked · "+format(date,"MMMM yyyy"),14,false);
        a.text(body,ready?minutes/60+"h "+minutes%60+"m":"…",40,true);
        body.addView(new Space(a),1,dp(gap));
        if(ready)a.text(body,h.spans.isEmpty()?"No check-in yet":"In "+clockLabel(h.spans.get(0)[0])+
            (active?"   Now ":"   Out ")+clockLabel(h.spans.get(h.spans.size()-1)[1]),14,false);
        int start=completed==0?0:Math.round((float)starts/completed);
        int end=completed==0?0:Math.round((float)ends/completed);
        if(completed>0)a.text(body,"Your average day, "+clockLabel(start)+" – "+clockLabel(end),12,false);
        boolean extended=(completed>0 && (start<360||end>1320)) || h.spans.stream().anyMatch(pair->pair[0]<360||pair[1]>1320);
        View track=new View(a){
            protected void onDraw(Canvas c){
                Paint paint=new Paint();
                paint.setColor(a.edge);
                for(int x=0;x<getWidth();x+=dp(10))c.drawRect(x,0,x+dp(1),getHeight(),paint);
                paint.setColor(orange);
                float scale=getWidth()/(extended?1440f:960f);
                int offset=extended?0:360;
                if(end>start){
                    Paint guide=new Paint(Paint.ANTI_ALIAS_FLAG);
                    guide.setStyle(Paint.Style.STROKE);
                    guide.setStrokeWidth(dp(1));
                    guide.setColor(MUTED);
                    guide.setPathEffect(new DashPathEffect(new float[]{dp(3),dp(3)},0));
                    c.drawRoundRect((start-offset)*scale,dp(4),(end-offset)*scale,getHeight()-dp(4),dp(radius),dp(radius),guide);
                }
                for(int[] span:h.spans)c.drawRoundRect((span[0]-offset)*scale,dp(8),(span[1]-offset)*scale,getHeight()-dp(8),dp(radius),dp(radius),paint);
            }
        };
        body.addView(new Space(a),1,dp(gap));body.addView(track,-1,dp(38));
        LinearLayout ticks=row(body,28);
        for(String t:(extended?"12am 6am 12pm 6pm 12am":"6am 10am 2pm 6pm 10pm").split(" "))label(ticks,t,10,0,null);
        body.addView(new Space(a),1,dp(gap));
        monthCounts(body);
        body.addView(new Space(a),1,dp(gap));
        a.text(body,"LAST 7 DAYS",11,false);
        LinearLayout chart=row(body,140);
        for(int i=6;i>=0;i--){
            LocalDate d=date.minusDays(i);
            Hours day=new Hours(d);
            LinearLayout col=a.column(4);col.setGravity(Gravity.BOTTOM);
            chart.addView(col,new LinearLayout.LayoutParams(0,-1,1));
            label(row(col,24),day.total>0?day.shortTime():"",10,0,null);
            View bar=new View(a);
            List<JSONObject> entries=records(d);
            bar.setBackgroundColor(day.total>0?(i==0?orange:0xff419c50):entries.isEmpty()?a.edge:color(entries.get(0)));
            col.addView(bar,-1,dp(Math.max(3,Math.min(80,day.total/9))));
            label(row(col,24),format(d,"EEE"),11,0,null);
        }
        LinearLayout actions=a.column(gap);view.addView(actions,-1,-2);
        Button punch=a.button(posting?"Saving…":active?"Check out":"Check in",true,v->{
            if(posting)return;
            posting=true;v.setEnabled(false);
            run(()->Account.request("/api/attendance","POST",new JSONObject().put("eventType",active?"OUT":"IN")
                .put("eventTime",Instant.now().toString())),r->{posting=false;load();});
        });
        punch.setEnabled(ready&&!posting&&!refreshing);
        actions.addView(punch,-1,dp(54));
        view.postDelayed(tick,60000);
    }
    void render(){
        view.removeCallbacks(tick);
        clear();
        LinearLayout header=a.column(gap);view.addView(header,-1,-2);
        LinearLayout nav=row(header,field);
        ImageView icon=new ImageView(a);icon.setImageResource(R.drawable.whim);nav.addView(icon,dp(34),dp(34));
        String period=format(focus,range.equals("Year")?"yyyy":range.equals("Day")?"d MMM yyyy":"MMMM yyyy");
        if(!today)label(nav,"‹",22,32,()->move(-1));
        TextView heading=label(nav,today?"Hi, "+name.split(" ")[0]+"\n"+format(LocalDate.now(zone),"EEEE, d MMMM"):activity?"Activity\n"+period:period,15,0,null);
        heading.setSingleLine(false);heading.setGravity(Gravity.CENTER_VERTICAL);heading.setPadding(dp(10),0,0,0);
        if(!today){
            label(nav,"›",22,32,()->move(1));
        }
        label(nav,"☷",21,40,this::account).setContentDescription("Settings and account");
        if(!today&&!activity&&range.equals("Month"))label(row(header,22),"Tap a day for details",11,0,null).setTextColor(MUTED);
        if(today)todayView();
        else if(activity)agenda();
        else if(range.equals("Year"))year();
        else{
            monthCounts(header);
            if(activity||!range.equals("Month"))agenda();else month();
        }
        if(failed)label(row(view,36),ready?"Refresh failed · Retry":"Couldn’t load records · Retry",13,0,this::sync);
        else if(refreshing || !authenticated){
            ProgressBar bar=new ProgressBar(a,null,android.R.attr.progressBarStyleHorizontal);
            bar.setIndeterminate(true);
            bar.setContentDescription("Refreshing records");
            view.addView(bar,-1,dp(4));
        }
        LinearLayout tabs=row(view,62);
        for(String tab:new String[]{"Today","Calendar","Activity"}){
            boolean chosen=today?tab.equals("Today"):activity?tab.equals("Activity"):tab.equals("Calendar");
            TextView item=label(tabs,tab,14,0,()->{
                if(posting)return;
                today=tab.equals("Today");activity=tab.equals("Activity");range="Month";
                if(today)focus=LocalDate.now(zone);
                load();
            });
            item.setBackgroundColor(PAPER);item.setTextColor(chosen?orange:MUTED);
            item.setSelected(chosen);
            item.setGravity(Gravity.CENTER);
            item.setCompoundDrawablePadding(dp(4));
            Bitmap glyph=Bitmap.createBitmap(dp(20),dp(20),Bitmap.Config.ARGB_8888);
            Canvas canvas=new Canvas(glyph);
            canvas.scale(dp(20)/20f,dp(20)/20f);
            Paint stroke=new Paint(Paint.ANTI_ALIAS_FLAG);
            stroke.setColor(chosen?INK:MUTED);stroke.setStyle(Paint.Style.STROKE);stroke.setStrokeWidth(1.4f);
            if(tab.equals("Today")){
                canvas.drawCircle(10,10,8,stroke);canvas.drawLines(new float[]{10,5,10,10,10,10,14,12},stroke);
            }else if(tab.equals("Calendar")){
                canvas.drawRect(2,4,18,18,stroke);canvas.drawLines(new float[]{2,8,18,8,6,2,6,6,14,2,14,6},stroke);
            }else for(int y=5;y<16;y+=5){canvas.drawLine(2,y,4,y,stroke);canvas.drawLine(7,y,18,y,stroke);}
            item.setCompoundDrawablesWithIntrinsicBounds(null,new BitmapDrawable(a.getResources(),glyph),null,null);
            if(chosen){
                GradientDrawable mark=new GradientDrawable();mark.setColor(orange);mark.setSize(dp(90),dp(2));
                item.setForeground(mark);item.setForegroundGravity(Gravity.TOP|Gravity.FILL_HORIZONTAL);
            }
        }
    }
    void month(){
        LinearLayout weekdays=row(view,30);
        for(String day:"SUN MON TUE WED THU FRI SAT".split(" "))label(weekdays,day,layout.optInt("weekdaySize",10),0,null);
        LocalDate first=focus.withDayOfMonth(1);
        int offset=first.getDayOfWeek().getValue()%7;
        int weeks=(offset+focus.lengthOfMonth()+6)/7;
        ScrollView scroller=new ScrollView(a);scroller.setFillViewport(true);
        LinearLayout grid=a.column(0);scroller.addView(grid);
        view.addView(scroller,new LinearLayout.LayoutParams(-1,0,1));
        for(int w=0;w<weeks;w++){
            LinearLayout line=a.column(0);line.setOrientation(LinearLayout.HORIZONTAL);
            grid.addView(line,new LinearLayout.LayoutParams(-1,dp(24+chip*2),1));
            for(int j=0;j<7;j++){
                LocalDate d=first.plusDays(w*7+j-offset);
                LinearLayout cell=a.column(2);
                cell.setBackground(a.surface(PAPER,0));cell.setOnClickListener(v->day(d));cell.setFocusable(true);
                line.addView(cell,new LinearLayout.LayoutParams(0,-1,1));
                boolean current=d.getMonth()==focus.getMonth();
                TextView number=label(row(cell,16),String.valueOf(d.getDayOfMonth()),layout.optInt("dateSize",12),0,null);
                number.setGravity(Gravity.CENTER);
                if(!current){number.setAlpha(.35f);continue;}
                if(d.equals(LocalDate.now(zone)))number.setTextColor(orange);
                if(!ready){
                    cell.setEnabled(false);
                    if(failed)continue;
                    View placeholder=new View(a);
                    placeholder.setBackground(a.surface(a.edge,radius));
                    cell.addView(placeholder,-1,dp(chip));
                    continue;
                }
                List<JSONObject> list=records(d);
                if(list.stream().anyMatch(o->caption(o,false).equals("Weekly Off"))){
                    int side=dp(12);
                    Bitmap stripes=Bitmap.createBitmap(side,side,Bitmap.Config.ARGB_8888);
                    Canvas canvas=new Canvas(stripes);Paint pen=new Paint();
                    pen.setColor((INK&0xffffff)|0x11000000);pen.setStrokeWidth(dp(4));
                    for(int x=0;x<=2*side;x+=side)canvas.drawLine(x,0,x-side,side,pen);
                    BitmapDrawable tile=new BitmapDrawable(a.getResources(),stripes);
                    tile.setTileModeXY(Shader.TileMode.REPEAT,Shader.TileMode.REPEAT);
                    cell.setBackground(new LayerDrawable(new Drawable[]{a.surface(PAPER,0),tile}));
                    list.removeIf(o->caption(o,false).equals("Weekly Off"));
                    cell.setContentDescription(format(d,"d MMMM")+" Weekly off");
                }
                if(list.isEmpty())continue;
                Hours h=new Hours(d);
                if(!d.isAfter(LocalDate.now(zone)) && h.total>0)label(row(cell,18),h.shortTime(),10,0,null);
                cell.setGravity(Gravity.CENTER_HORIZONTAL);
                cell.addView(new Space(a),new LinearLayout.LayoutParams(1,0,1));
                View marker=new View(a);marker.setBackgroundColor(color(list.get(0)));
                cell.addView(marker,dp(22),dp(4));cell.addView(new Space(a),1,dp(4));
                cell.setContentDescription(format(d,"d MMMM")+" "+caption(list.get(0),false));
            }
        }
        LinearLayout legend=row(view,40);
        for(String key:new String[]{"Office","Leave","Home","Weekly off"})label(legend,key,11,0,null).setTextColor(new int[]{0xff419c50,0xffdba400,0xff528aff,MUTED}[legend.getChildCount()-1]);
    }
    void year(){
        LinearLayout body=scroll(view);
        for(int m=1;m<=12;m+=2){
            LinearLayout pair=row(body,190);
            for(int n=m;n<=m+1;n++){
                LocalDate first=focus.withMonth(n).withDayOfMonth(1);
                LinearLayout mini=a.column(4);pair.addView(mini,new LinearLayout.LayoutParams(0,-1,1));
                label(row(mini,28),format(first,"MMMM"),14,0,()->{focus=first;range="Month";load();});
                LinearLayout strip=null;
                for(int i=0;i<49;i++){
                    if(i%7==0)strip=row(mini,21);
                    int num=i-6-first.getDayOfWeek().getValue()%7;
                    boolean valid=num>0&&num<=first.lengthOfMonth();
                    LocalDate date=first.plusDays(num-1);
                    TextView t=label(strip,i<7?"SMTWTFS".substring(i,i+1):valid?""+num:"",10,0,null);
                    if(valid)t.setOnClickListener(v->{focus=date;range="Day";load();});
                    if(valid&&date.equals(LocalDate.now(zone))){t.setBackgroundColor(INK);t.setTextColor(PAPER);}
                }
            }
        }
    }
    boolean needsReview(LocalDate d){
        if(d.isAfter(LocalDate.now(zone)))return false;
        int in=0,out=0;boolean leave=false,home=false;
        for(JSONObject o:records(d)){
            switch(type(o)){
                case "IN":in++;break;
                case "OUT":out++;break;
                case "LEAVE":leave=!"Weekly Off".equals(o.optString("leave_category"))||leave;break;
                case "WFH":home=true;break;
            }
        }
        return out>in||in>out+(d.equals(LocalDate.now(zone))?1:0)||leave&&(home||in+out>0||off(d));
    }
    void agenda(){
        if(activity){
            LinearLayout tools=row(view,field);
            label(tools,filter+"  ▾",13,0,()->choose("Filter",new String[]{"All","Check-in","Check-out","Leave","Work from home","Weekly Off","Needs review"},s->{filter=s;render();}));
            label(tools,oldest?"Oldest first":"Newest first",13,0,()->{oldest=!oldest;render();});
        }
        LinearLayout body=scroll(view);
        if(!ready)return;
        int count=range.equals("Day")?1:range.equals("Week")?7:focus.lengthOfMonth();
        LocalDate start=count==1?focus:count==7?week():focus.withDayOfMonth(1);
        for(int i=0;i<count;i++){
            LocalDate d=start.plusDays(activity&&!oldest?count-i-1:i);
            List<JSONObject> list=records(d);
            if(activity&&filter.equals("Needs review")){if(!needsReview(d))continue;}
            else if(activity&&!filter.equals("All"))list.removeIf(o->{
                int k=Arrays.asList(types).indexOf(type(o));
                return !filter.equals(caption(o,false).equals("Weekly Off")?"Weekly Off":labels[k]);
            });
            if(activity&&list.isEmpty())continue;
            list.sort(Comparator.comparing(log -> log.has("event_time")
                ? Instant.parse(log.optString("event_time")) : Instant.MAX));
            boolean planned=d.isAfter(LocalDate.now(zone)) && list.stream().anyMatch(log -> !caption(log,false).equals("Weekly Off"));
            label(row(body,field),format(d,"EEE, d MMM yyyy")+(planned?" · Planned":"")+"    +",14,0,()->day(d));
            if(activity && needsReview(d))label(row(body,24),"Needs review",12,0,null).setTextColor(orange);
            for(JSONObject log:list)label(row(body,34),caption(log,false),13,0,()->day(d)).setBackgroundColor((color(log)&0xffffff)|0x26000000);
        }
        if(body.getChildCount()==0)a.text(body,"No matching activity",14,false);
    }
    interface Choice{void select(String s);}
    void choose(String heading,String[] options,Choice choice){
        LinearLayout body=a.column(gap);Dialog dialog=popup(heading,body);
        for(String s:options)label(row(body,field),s,15,0,()->{dialog.dismiss();choice.select(s);});
    }
    Dialog popup(String heading,LinearLayout body){
        Dialog dialog=new Dialog(a);dialog.requestWindowFeature(Window.FEATURE_NO_TITLE);
        ScrollView box=new ScrollView(a);box.addView(body);title(body,heading);
        body.addView(new Space(a),1,dp(gap));
        dialog.setContentView(box);dialog.setCanceledOnTouchOutside(true);
        dialog.getWindow().setBackgroundDrawable(a.surface(PAPER,radius));
        dialog.show();dialog.getWindow().setLayout(Math.min(dp(420),a.getResources().getDisplayMetrics().widthPixels-dp(32)),-2);
        return dialog;
    }
    void day(LocalDate d){
        LinearLayout body=a.column(gap);Dialog dialog=popup(format(d,"EEE, d MMM yyyy"),body);
        dialog.getWindow().setGravity(Gravity.BOTTOM);
        dialog.getWindow().setLayout(-1,-2);
        Hours hours=new Hours(d);
        if(hours.total>0)a.text(body,hours.shortTime()+" at the office",14,false);
        body.addView(new Space(a),1,dp(gap));
        for(JSONObject log:records(d)){
            String note=log.isNull("event_label")?"":log.optString("event_label");
            String desc=caption(log,false)+(note.isEmpty()?"":" · "+note);
            LinearLayout line=row(body,48);
            line.setBackgroundColor((color(log)&0xffffff)|0x22000000);
            label(line,desc,14,0,null);
            if(log.has("id"))label(line,"×",20,44,()->new AlertDialog.Builder(a).setTitle("Delete this record?")
                .setMessage(desc).setNegativeButton("Cancel",null).setPositiveButton("Delete",(x,i)->{
                    dialog.dismiss();run(()->Account.request("/api/attendance/"+log.getLong("id"),"DELETE",null),r->load());
                }).show()).setContentDescription("Delete "+desc);
        }
        LinearLayout actions=row(body,48);
        label(actions,"Mark as leave",14,0,()->{dialog.dismiss();add(d,2);});
        label(actions,"Work from home",14,0,()->{dialog.dismiss();add(d,3);});
        action(body,"Add a missed entry",()->{dialog.dismiss();add(d);});
    }
    void add(LocalDate date){add(date,0);}
    void add(LocalDate date,int initial){
        LinearLayout body=a.column(gap);Dialog dialog=popup("Add new record",body);
        int[] kind={initial};String[] category={categories[0]};LocalTime[] time={LocalTime.of(9,0)};
        a.text(body,format(date,"EEE, d MMM yyyy"),14,false);
        TextView type=label(row(body,48),labels[initial]+"  ▾",15,0,null);
        type.setBackground(a.surface(PAPER,radius));
        TextView detail=label(row(body,48),"09:00",15,0,null);
        detail.setBackground(a.surface(PAPER,radius));
        if(initial==2)detail.setText(category[0]+"  ▾");
        if(initial==3)((View)detail.getParent()).setVisibility(View.GONE);
        EditText note=input(body,"Optional note",1);
        type.setOnClickListener(v->choose("Record type",labels,s->{
            kind[0]=Arrays.asList(labels).indexOf(s);type.setText(s+"  ▾");
            time[0]=LocalTime.of(kind[0]==1?17:9,0);
            ((View)detail.getParent()).setVisibility(kind[0]==3?View.GONE:View.VISIBLE);
            detail.setText(kind[0]==2?category[0]+"  ▾":time[0].toString());
        }));
        detail.setOnClickListener(v->{
            if(kind[0]==2)choose("Leave type",categories,s->{category[0]=s;detail.setText(s+"  ▾");});
            else new TimePickerDialog(a,(picker,h,m)->{time[0]=LocalTime.of(h,m);detail.setText(time[0].toString());},time[0].getHour(),time[0].getMinute(),false).show();
        });
        action(body,"Save",()->{
            dialog.dismiss();
            String description=note.getText().toString();
            run(()->Account.request("/api/attendance","POST",new JSONObject().put("eventType",types[kind[0]])
                .put("eventTime",date.atTime(time[0]).atZone(zone).toInstant().toString())
                .put("leaveCategory",kind[0]==2?category[0]:null).put("eventLabel",description)),r->load());
        });
    }
    void settings(){
        LinearLayout body=a.column(gap);Dialog dialog=popup("Weekly off days",body);
        boolean[][] selected=new boolean[7][5];
        for(int i=0;i<rules.length();i++){
            JSONObject rule=rules.optJSONObject(i);JSONArray weeks=rule.optJSONArray("weeks");
            for(int j=0;j<weeks.length();j++)selected[rule.optInt("weekday")][weeks.optInt(j)-1]=true;
        }
        for(int i=0;i<7;i++){
            a.text(body,new String[]{"Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"}[i],14,true);
            LinearLayout line=row(body,field);
            for(int j=0;j<5;j++){
                int d=i,w=j;
                TextView t=label(line,new String[]{"1st","2nd","3rd","4th","5th"}[j],13,0,null);
                Runnable paint=()->{t.setBackground(a.surface(selected[d][w]?INK:PAPER,radius));t.setTextColor(selected[d][w]?PAPER:INK);};
                paint.run();t.setOnClickListener(v->{selected[d][w]=!selected[d][w];paint.run();});
            }
        }
        action(body,"Save",()->{
            dialog.dismiss();
            run(()->{
                JSONArray next=new JSONArray();
                for(int i=0;i<7;i++){
                    JSONArray weeks=new JSONArray();
                    for(int j=0;j<5;j++)if(selected[i][j])weeks.put(j+1);
                    if(weeks.length()>0)next.put(new JSONObject().put("weekday",i).put("weeks",weeks));
                }
                return Account.request("/api/settings/attendance","POST",new JSONObject().put("recurringRules",next));
            },r->sync());
        });
    }
    void appearance(){
        if(!theme.has("design")){a.message("Account appearance needs the latest WHIM server.");return;}
        LinearLayout body=a.column(gap);Dialog dialog=popup("Make it yours",body);
        JSONObject current=theme.optJSONObject("appearance");if(current==null)current=new JSONObject();
        JSONObject snapshot=theme;
        JSONObject colors=design.optJSONObject("colors");
        EditText canvas=input(body,"Background hex",1);
        String initial=current.optString("canvas","Black");
        canvas.setText(colors.has(initial)?colors.optJSONArray(initial).optString(0):initial);
        LinearLayout swatches=row(body,field);
        for(Iterator<String> it=colors.keys();it.hasNext();){
            String key=it.next(),hex=colors.optJSONArray(key).optString(0);
            TextView t=label(swatches,"",12,0,()->canvas.setText(hex));
            t.setBackground(a.surface(Color.parseColor(hex),radius));t.setContentDescription(key);
        }
        String[] font={current.optString("font","WHIM")};
        TextView face=label(row(body,48),font[0]+"  ▾",15,0,null);
        face.setOnClickListener(v->choose("Typeface",new String[]{"WHIM","System","Arial","Georgia","Mono","Serif"},s->{font[0]=s;face.setText(s+"  ▾");}));
        Map<String,SeekBar> controls=new LinkedHashMap<>();
        for(String key:new String[]{"noise","speed","lines","motion","borders","frost"}){
            LinearLayout line=row(body,field);
            label(line,key,13,68,null);
            SeekBar bar=new SeekBar(a);bar.setMax(design.optJSONObject("limits").optInt(key));bar.setProgress(fx.optInt(key));
            line.addView(bar,new LinearLayout.LayoutParams(0,-2,1));controls.put(key,bar);
        }
        String accent=current.optString("accent","Orange");
        action(body,"Save to account",()->{
            String hex=canvas.getText().toString().trim();
            if(!hex.matches("#[0-9a-fA-F]{6}")){canvas.setError("Enter # followed by six hex digits");return;}
            String selected=hex;
            for(Iterator<String> keys=colors.keys();keys.hasNext();){
                String key=keys.next();
                if(hex.equalsIgnoreCase(colors.optJSONArray(key).optString(0)))selected=key;
            }
            final String savedCanvas=selected;
            Map<String,Integer> effects=new HashMap<>();
            controls.forEach((k,v)->effects.put(k,v.getProgress()));
            dialog.dismiss();
            run(()->Account.request("/api/appearance","POST",new JSONObject()
                .put("updatedAt",snapshot.getLong("updatedAt")).put("userId",snapshot.getString("userId"))
                .put("appearance",new JSONObject().put("canvas",savedCanvas).put("font",font[0]).put("accent",accent).put("fx",new JSONObject(effects)))),
                result->{a.message("Appearance saved");sync();});
        });
    }
}
