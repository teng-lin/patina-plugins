import { computed, Scroll, Text, View, windowSize } from "nsh";
import { createGuide, OfferButton, revealRow, type Command, type Guide, type Views } from "patina-sdk";

export const api = 5;
type Read = () => Guide;
type Station = Guide["rows"][number];
const c = {
  sea:"#081425", card:"#152944", cell:"#1D3554", live:"#183E62", focus:"#1D507B",
  ring:"#8DE7FF", ink:"#F5FAFF", sub:"#C8DDF4", accent:"#85D8FF", wash:"#284D70",
};
const single = {numberOfLines:1, textOverflow:"ellipsis" as const};
const join = (...fields: (string | undefined)[]) => fields.filter(Boolean).join("   ·   ");

function chip(id: string, label: string, action: Command | undefined, active=false, focused=false) {
  if (!label) return null;
  return <View style={{height:48,minWidth:48,maxWidth:260,flexShrink:0,borderRadius:12,
    backgroundColor:focused?c.focus:active?c.live:c.card,borderColor:c.ring,borderWidth:focused?3:0}}
    hoverStyle={action?{backgroundColor:c.wash}:undefined}>
    <OfferButton testID={"harbor-"+id} label={()=>label} command={()=>action}>
      <View style={{flex:1,justifyContent:"center",alignItems:"center",paddingHorizontal:14}}>
        <Text style={{...single,fontSize:15,fontWeight:"600",color:action?c.ink:c.sub}}>{(active?"✓  ":"")+label}</Text>
      </View>
    </OfferButton>
  </View>;
}

function tools(f: Guide) {
  const choice = (id:string, item:Guide["groups"] | undefined) =>
    item ? chip(id,item.label,item.run,item.selected,item.focused) : null;
  return <Scroll horizontal style={{height:50,flexShrink:0}} contentStyle={{gap:7,alignItems:"center"}}>
    {chip("groups",(f.groups.label||"Channels")+"  ▾",f.groups.run,f.groups.selected,f.groups.focused)}
    {chip("now",f.now.label||"Now",f.now.run,f.now.selected,f.now.focused)}
    {chip("earlier","Earlier",f.earlier)}
    {chip("later","Later",f.later)}
    {choice("options",f.menu)}
    {choice("favorites",f.favorites)}
    {choice("all",f.allChannels)}
    {f.preview.open?chip("player","Player",f.preview.open,false,f.preview.focused):null}
    {f.home?chip("home","Home",f.home):null}
    {f.navigation?.map((n,i)=>chip("nav-"+i,n.label,n.run,n.selected))}
    {choice("add",f.addPlaylist)}
  </Scroll>;
}

function fraction(row?:Station) {
  const a=row?.startOffsetMinutes, b=row?.endOffsetMinutes;
  return a!=null && b!=null && a<0 && b>0 ? -a/(b-a) : 0;
}
function detail(f:Guide, short:boolean, wide:boolean) {
  const item=f.rows.find(r=>r.focused);
  const channel=item?.channel || f.channel;
  const title=item?.title || f.title;
  const progress=fraction(item);
  return <View style={{height:short?74:wide?144:116,flexDirection:"row",gap:16,alignItems:"center",
      paddingHorizontal:short?10:16,borderRadius:14,backgroundColor:c.card}}>
    {wide && !short?<View style={{width:192,height:112,borderRadius:10,backgroundColor:c.sea,
       justifyContent:"center",alignItems:"center",gap:9}}>
      <Text style={{fontSize:17,fontWeight:"700",color:c.accent,letterSpacing:2}}>HARBOR</Text>
      <Text style={{fontSize:23,color:c.ink,...single}}>{f.time}</Text>
    </View>:null}
    <View style={{flex:1,minWidth:0,gap:short?3:6}}>
      <View style={{flexDirection:"row",alignItems:"center",gap:10}}>
        <View testID="trial-focus" style={{flexShrink:1,minWidth:0}}>
          <Text style={{...single,color:c.accent,fontSize:short?15:18,fontWeight:"700"}}>{channel}</Text>
        </View>
        <Text style={{...single,color:c.sub,fontSize:14,flexShrink:1}}>{join(item?.playing?"Playing":item?.live?"Live":"",item?.timeSpan||f.timeSpan,f.source)}</Text>
      </View>
      <Text role="header" style={{...single,color:c.ink,fontWeight:"700",fontSize:short?20:wide?27:22}}>{title||f.emptyMessage||"Live TV"}</Text>
      {!short && f.description?<Text style={{fontSize:15,color:c.sub,numberOfLines:wide?2:1,textOverflow:"ellipsis"}}>{f.description}</Text>:null}
      {progress?<View style={{height:4,flexDirection:"row",backgroundColor:c.sea,borderRadius:2}}>
        <View style={{flex:progress,backgroundColor:c.ring}}/><View style={{flex:1-progress}}/>
      </View>:null}
    </View>
  </View>;
}

function lineup(read:Read,wide:boolean,short:boolean) {
  const grid=createGuide(read);
  const rail=wide?214:short?147:178;
  const height=short?56:wide?68:64;
  const rows=Array.from({length:9},(_,i)=>{
    const slot=grid.row(i);
    const at=()=>read().rows[i];
    const focus=revealRow(slot.focused);
    const selectable=()=>!!slot.select();
    const next=()=>at()?.next;
    return ()=>slot.visible()?<View testID={"trial-row-"+i} ref={focus.ref} onLayout={focus.onLayout}
      style={{flexDirection:"row",alignItems:"center",height,flexShrink:0,gap:5}}>
      <View style={{flex:1,minWidth:0,height}}>
        <View style={{flex:1,flexDirection:"row",gap:6,pointerEvents:"none"}}>
          <View style={{width:rail,borderRadius:9,paddingHorizontal:10,justifyContent:"center",backgroundColor:slot.focused()?c.focus:c.card}}>
            <Text style={{...single,fontWeight:"700",fontSize:wide?17:15,color:c.ink}}>{slot.channel()}</Text>
            {slot.playing()?<Text style={{fontSize:14,color:c.ring}}>▶ Playing</Text>:null}
          </View>
          <View style={{flex:1,minWidth:0,borderRadius:9,justifyContent:"center",gap:2,paddingHorizontal:12,
              borderWidth:slot.focused()?3:0,borderColor:c.ring,
              backgroundColor:slot.focused()?c.focus:at()?.live?c.live:c.cell}}>
            <Text style={{...single,fontSize:wide?17:15,fontWeight:"600",color:c.ink}}>{slot.title()||"Schedule unavailable"}</Text>
            <Text style={{...single,fontSize:14,color:c.sub}}>{join(at()?.live?"Live":"",at()?.timeSpan,!wide?slot.nextTitle()&&"Next  "+slot.nextTitle():"")}</Text>
          </View>
          {wide?<View style={{flex:0.76,minWidth:0,borderRadius:9,paddingHorizontal:12,justifyContent:"center",gap:2,backgroundColor:c.card}}>
            <Text style={{...single,fontSize:16,color:c.ink}}>{slot.nextTitle()||"—"}</Text>
            <Text style={{...single,fontSize:14,color:c.sub}}>{next()?.timeSpan||""}</Text>
          </View>:null}
        </View>
        <Each of={selectable()?[at()!]:[]} key={(item:Station)=>item}>
          {entry=>{
            const row=entry();
            return <View testID={"trial-select-"+i} accessible role="button"
              accessibilityLabel={join(row.channel,row.title,row.timeSpan)}
              accessibilityState={{selected:row.focused}}
              onPress={row.select} onLongPress={row.menu} onContextMenu={row.menu}
              hoverStyle={{backgroundColor:"#FFFFFF16"}}
              style={{position:"absolute",left:0,right:0,top:0,bottom:0,borderRadius:9}}/>;
          }}
        </Each>
      </View>
      <View style={{width:48,height:48,borderRadius:12,backgroundColor:slot.menu()?c.card:c.sea}}
        hoverStyle={slot.menu()?{backgroundColor:c.wash}:undefined}>
        {slot.menu()?<OfferButton command={slot.menu} testID={"trial-options-"+i} label={()=>"Options for "+slot.channel()}>
          <View style={{flex:1,justifyContent:"center",alignItems:"center"}}><Text style={{color:c.ink,fontSize:18}}>•••</Text></View>
        </OfferButton>:null}
      </View>
    </View>:null;
  });
  return <View style={{flex:1,minHeight:0,gap:6}}>
    <View style={{flexDirection:"row",alignItems:"center",gap:6,height:24}}>
      <Text style={{...single,width:rail,fontSize:14,color:c.sub,fontWeight:"600"}}>{grid.time()||"Channels"}</Text>
      <Text style={{...single,flex:1,fontSize:14,color:c.accent,fontWeight:"700"}}>Programme</Text>
      {wide?<Text style={{flex:0.76,fontSize:14,color:c.sub}}>Up next</Text>:null}
      <View style={{width:48}}/>
    </View>
    <Scroll style={{flex:1,minHeight:0}} contentStyle={{gap:5,paddingBottom:8}}>
      {rows}
      {()=>!grid.count()?<View style={{padding:18,gap:12,alignItems:"center"}}>
        <Text style={{fontSize:18,color:c.sub}}>{read().emptyMessage||"No channels in this group"}</Text>
        {chip("empty",read().emptyAction.label,read().emptyAction.run)}
      </View>:null}
    </Scroll>
    {()=>read().rowsUp||read().rowsDown?<View style={{flexDirection:"row",justifyContent:"flex-end",gap:8}}>
      {chip("up","↑  Previous",read().rowsUp)}
      {chip("down","↓  More",read().rowsDown)}
    </View>:null}
  </View>;
}

export function mountedGuide(read:Read) {
  const layout=computed(()=>{
    const f=read(), size=windowSize();
    return f.covered?"hidden":[size.width-f.columnsWidth>=820,size.height<565,f.columnsWidth].join("/");
  });
  return <View testID="trial-guide" style={{flex:1,minHeight:0}}>
    {()=>{
      const state=layout();
      if(state==="hidden") return null;
      const [w,s,offset]=state.split("/");
      const wide=w==="true", short=s==="true";
      return <View style={{flex:1,minHeight:0,marginLeft:Number(offset),backgroundColor:c.sea,
        paddingHorizontal:wide?20:10,paddingVertical:short?6:12,gap:short?5:9}}>
        {()=>detail(read(),short,wide)}
        {()=>tools(read())}
        {lineup(read,wide,short)}
      </View>;
    }}
  </View>;
}
export const views={guide:(frame:Guide)=>mountedGuide(()=>frame)} satisfies Views;
