import { cleanup, computed, Scroll, Text, View, windowSize } from "nsh";
import { createGuide, revealRow, type Command, type Guide } from "patina-sdk";

export const api = 5;
export const guideReturn = "direct";
export const views = { guide: (frame: Guide) => mountedGuide(() => frame) };

const gold = "#D5AD59", pale = "#F6D995", ash = "#B0AFB3", ink = "#100D08";
const line = {numberOfLines:1, textOverflow:"ellipsis"} as const;
const fill = {position:"absolute",left:0,right:0,top:0,bottom:0} as const;
type Station = Guide["rows"][number];
type Stamp = {frame:Guide; serial:number};
type Feed = () => Stamp;
const words = (...values:string[]) => values.filter(Boolean).join("  ·  ");

// The frame is the lifetime of this button, including its secondary gesture.
function hit(feed:Feed, offer:Stamp, id:string, label:string, run?:Command, menu?:Command, selected=false) {
  let alive=true;
  cleanup(()=>{alive=false});
  const guard=(fn?:Command)=>fn ? ()=>{
    if(alive && feed()===offer && !offer.frame.covered) fn();
  } : undefined;
  return <View testID={id} accessible role="button" accessibilityLabel={label}
    accessibilityState={{selected,disabled:!run}}
    style={{...fill,borderRadius:7}} hoverStyle={{backgroundColor:"#FFE6AD24"}}
    activeStyle={{backgroundColor:"#FFD88741"}} onPress={guard(run)}
    onLongPress={guard(menu)} onContextMenu={guard(menu)}/>;
}

function control(feed:Feed, offer:Stamp, id:string, text:string, run?:Command, selected=false, label=text, rail=false) {
  return <View style={{height:rail?49:44, minWidth:44, maxWidth:rail?240:190,flexShrink:0,
    justifyContent:"center",paddingHorizontal:rail?14:11,borderRadius:8,borderWidth:selected?2:1,
    borderColor:selected?gold:"#252527",backgroundColor:selected?"#342812":"#101011"}}>
    <Text accessibilityElementsHidden style={{...line,fontSize:rail?16:14,
      fontWeight:selected?"700":"500",color:selected?pale:run?"#FAFAFA":"#999999"}}>{text}</Text>
    {hit(feed,offer,id,label,run,undefined,selected)}
  </View>;
}

function tools(feed:Feed, offer:Stamp, sidebar:boolean) {
  const f=offer.frame;
  const buttons=[
    control(feed,offer,"dusk-groups", f.columnsOpen?"Close groups":f.groups.label||"Groups",
      f.columnsOpen?f.closeColumns:f.groups.run,f.columnsOpen||f.groups.focused),
    control(feed,offer,"dusk-earlier","‹",f.earlier,false,"Earlier"),
    control(feed,offer,"dusk-now",f.now.label||"Now",f.now.run,f.now.focused||f.now.selected),
    control(feed,offer,"dusk-later","›",f.later,false,"Later"),
    control(feed,offer,"dusk-prev","↑",f.rowsUp,false,"Previous channels"),
    control(feed,offer,"dusk-next","↓",f.rowsDown,false,"More channels"),
  ];
  if(f.preview.playing && f.preview.open) buttons.push(control(feed,offer,"dusk-player","Player",f.preview.open,f.preview.focused));
  if(f.menu.run) buttons.push(control(feed,offer,"dusk-options",f.menu.label||"Menu",f.menu.run,f.menu.focused));
  if(!sidebar) buttons.push(...navigation(feed,offer,false));
  return <Scroll horizontal style={{flex:1,minWidth:0,height:46}} contentStyle={{flexDirection:"row",alignItems:"center",gap:6}}>
    {buttons}
  </Scroll>;
}

function navigation(feed:Feed,offer:Stamp,rail:boolean) {
  const f=offer.frame;
  const links=(f.navigation??[]).map((v,i)=>control(feed,offer,"dusk-route-"+i,v.label,v.run,v.selected||f.destinationFocus===i,v.label,rail));
  if(f.openRail) links.unshift(control(feed,offer,"dusk-browse","Browse",f.openRail,false,"Browse",rail));
  const lists=[f.favorites,f.allChannels];
  lists.forEach((v,i)=>{
    if(v?.label) links.push(control(feed,offer,"dusk-list-"+i,(i===0?"★  ":"")+v.label,v.run,v.focused||v.selected,v.label,rail));
  });
  return links;
}

function fraction(row?:Station) {
  const a=row?.startOffsetMinutes,b=row?.endOffsetMinutes;
  if(a===undefined || b===undefined || !Number.isFinite(a)||!Number.isFinite(b)||a>0||b<=0) return undefined;
  return -a/(b-a);
}

function details(f:Guide,short:boolean) {
  const row=f.rows.find(v=>v.focused);
  const pos=row?.title?fraction(row):undefined;
  const title=!f.rows.length?"Live TV":row?.title||f.title||(row?.next.title?"Next  ·  "+row.next.title:"Programme unavailable");
  return <View testID="trial-focus" style={{height:short?76:148,flexShrink:0,justifyContent:"center",gap:short?2:7,
    paddingHorizontal:10,borderBottomWidth:1,borderColor:"#666565"}}>
    <View style={{flexDirection:"row",alignItems:"center",gap:12}}>
      <Text style={{...line,flexShrink:1,fontSize:short?19:29,fontWeight:"600",color:"#FFFFFF"}}>{title}</Text>
      {row?.live?<Text style={{color:gold,fontWeight:"700",fontSize:13}}>LIVE</Text>:null}
    </View>
    <View style={{flexDirection:"row",alignItems:"center",gap:12}}>
      <Text style={{...line,flexShrink:1,color:pale,fontWeight:"600",fontSize:short?14:17}}>{row?.channel??f.channel}</Text>
      <Text style={{...line,color:ash,fontSize:short?13:16}}>{row?.timeSpan??f.timeSpan}</Text>
      {pos!==undefined?<View style={{width:short?55:115,height:4,backgroundColor:"#3A301E"}}>
        <View style={{height:4,width:Math.round((short?55:115)*pos),backgroundColor:gold}}/>
      </View>:null}
    </View>
    {!short?<Text style={{fontSize:16,color:ash,numberOfLines:2,textOverflow:"ellipsis"}}>
      {f.description||words(row?.next.title?"Up next":"",row?.next.title??"",row?.next.timeSpan??"")||f.source}
    </Text>:null}
  </View>;
}

function station(feed:Feed,index:number,slot:ReturnType<ReturnType<typeof createGuide>["row"]>,wide:boolean,short:boolean,channel:number) {
  const data=()=>feed().frame.rows[index];
  const focus=slot.focused;
  const cursor=computed(()=>feed().frame.time);
  const reveal=revealRow(()=>{
    if(!focus()) return false;
    cursor();
    return true;
  });
  const title=()=>slot.title()||"No programme data";
  const target=(stamp:Stamp)=>{
    const r=stamp.frame.rows[index];
    if(!r?.select) return null;
    return hit(feed,stamp,"trial-select-"+index,words(r.channel,r.title,r.timeSpan),r.select,r.menu,!!r.playing);
  };
  const options=(stamp:Stamp)=>{
    const r=stamp.frame.rows[index];
    return r?.menu?hit(feed,stamp,"trial-options-"+index,"Options for "+r.channel,r.menu):null;
  };
  // The remaining interval sets the split only when the host supplies it.
  const ratio=computed(()=>{
    const r=data();
    if(!wide||!r?.next.title) return 1;
    const end=r.endOffsetMinutes;
    return r.title && fraction(r)!==undefined && end!==undefined ? Math.max(.32,Math.min(.75,end/90)) : .56;
  });
  return <View testID={"trial-row-"+index} ref={reveal.ref} onLayout={reveal.onLayout}
    style={{height:short?52:64,flexShrink:0,flexDirection:"row",alignItems:"center",gap:4}}>
    <View style={{flexBasis:channel,flexGrow:ratio(),minWidth:0,flexDirection:"row",alignItems:"stretch",height:short?48:56}}>
      <View style={{width:channel,flexShrink:0,flexDirection:"row",alignItems:"center",gap:8,paddingHorizontal:8,
        borderRightWidth:2,borderColor:"#E64B42",backgroundColor:focus()?"#211B0F":"#000000"}}>
        {wide?<Text style={{color:gold,fontSize:16}}>{slot.playing()?"▶":focus()?"›":" "}</Text>:null}
        <Text style={{flex:1,numberOfLines:2,textOverflow:"ellipsis",color:focus()?pale:"#F2F1EE",
          fontWeight:focus()?"700":"500",fontSize:short?13:16}}>{slot.channel()}</Text>
      </View>
      <View testID={"dusk-current-"+index} style={{flex:1,minWidth:0,paddingHorizontal:10,justifyContent:"center",
        backgroundColor:focus()?gold:"#090909",borderWidth:focus()||data()?.live?2:1,
        borderColor:focus()?pale:data()?.live?"#AF8B3F":"#474747",borderRadius:7}}>
        <Text style={{...line,fontSize:short?14:16,fontWeight:focus()?"700":"500",color:focus()?ink:slot.select()?"#FFFFFF":ash}}>{title()}</Text>
        <Text style={{...line,fontSize:12,color:focus()?"#382B0C":ash}}>
          {words(data()?.timeSpan??"",!wide&&slot.nextTitle()?"Next  "+slot.nextTitle():"")}
        </Text>
      </View>
      <Each of={[feed()]} key={s=>s.serial}>{s=>target(s())}</Each>
    </View>
    {wide&&slot.nextTitle()?<View testID={"dusk-following-"+index} style={{flexGrow:1-ratio(),flexBasis:0,minWidth:0,height:short?48:56,justifyContent:"center",
      paddingHorizontal:10,backgroundColor:"#111112",borderColor:"#464647",borderWidth:1,borderRadius:7}}>
      <Text style={{...line,color:"#EEEEEF",fontSize:15}}>{slot.nextTitle()}</Text>
      <Text style={{...line,color:ash,fontSize:12}}>{data()?.next.timeSpan??""}</Text>
    </View>:null}
    <View style={{width:48,height:48,alignItems:"center",justifyContent:"center"}}>
      <Text style={{fontSize:16,color:focus()?gold:ash}}>{slot.menu()?"•••":""}</Text>
      <Each of={[feed()]} key={s=>s.serial}>{s=>options(s())}</Each>
    </View>
  </View>;
}

export function mountedGuide(read:()=>Guide) {
  const g=createGuide(read);
  let counter=0;
  const feed=computed(()=>({frame:read(),serial:++counter}));
  const mode=computed(()=>{
    const w=windowSize().width-read().columnsWidth;
    return (w>=1050 && (!!read().navigation?.length||!!read().favorites||!!read().openRail)?4:0)
      +(w>=820?2:0)+(windowSize().height<615?1:0);
  });
  function content(code:number) {
    const sidebar=code>=4,wide=!!(code&2),short=!!(code&1);
    const channel=wide?210:132;
    const rows=Array.from({length:9},(_,i)=>{
      const slot=g.row(i);
      return ()=>slot.visible()?station(feed,i,slot,wide,short,channel):null;
    });
    return <View style={{flex:1,minHeight:0,paddingHorizontal:wide?20:8,paddingTop:short?4:12}}>
      <View style={{height:short?49:58,flexShrink:0,flexDirection:"row",alignItems:"center",gap:wide?20:10}}>
        <Text style={{color:pale,fontSize:short?21:28,fontWeight:"800"}}>Dusk</Text>
        <Text style={{color:ash,fontSize:short?14:18,fontWeight:"600",maxWidth:wide?205:94,...line}}>{g.time()}</Text>
        <Each of={[feed()]} key={s=>s.serial}>{s=>tools(feed,s(),sidebar)}</Each>
      </View>
      <View style={{flex:1,minHeight:0,flexDirection:"row"}}>
        {sidebar?<Scroll style={{width:186,borderRightWidth:1,borderColor:"#6F6E6C"}} contentStyle={{gap:8,paddingRight:12,paddingTop:6}}>
          <Each of={[feed()]} key={s=>s.serial}>{s=>navigation(feed,s(),true)}</Each>
        </Scroll>:null}
        <View style={{flex:1,minWidth:0,paddingLeft:sidebar?12:0}}>
          <Each of={[feed()]} key={s=>s.serial}>{s=>details(s().frame,short)}</Each>
          <View style={{height:32,flexDirection:"row",alignItems:"center",borderBottomWidth:1,borderColor:"#686866"}}>
            <Text style={{width:channel,paddingHorizontal:8,fontSize:13,color:ash}}>Channels</Text>
            <Text style={{...line,flex:1,color:ash,fontSize:13,paddingHorizontal:8}}>{g.time()}</Text>
            {wide?<Text style={{color:ash,fontSize:13,paddingRight:56}}>Up next</Text>:null}
          </View>
          <Scroll style={{flex:1,minHeight:0}}>{rows}
            {!g.count()?<View style={{padding:14,gap:12}}>
              <Text style={{color:ash,fontSize:17}}>{read().emptyMessage||"No channels"}</Text>
              <Each of={[feed()]} key={s=>s.serial}>{s=>{
                const stamp=s(),c=stamp.frame.emptyAction;
                return c.run?control(feed,stamp,"dusk-empty",c.label||"Open",c.run,c.focused):null;
              }}</Each>
            </View>:null}
          </Scroll>
        </View>
      </View>
    </View>;
  }
  return <View testID="trial-guide" style={{flex:1,minHeight:0,marginLeft:read().columnsWidth,backgroundColor:"#000000"}}>
    {g.covered()?null:content(mode())}
  </View>;
}
