import {cleanup,computed,keymap,mount,signal,Text,View} from "nsh";
import type {Guide} from "patina-sdk";
import {api,mountedGuide,views} from "./Plugin";

function Preview(){
  const cursor=signal("19:25"),pos=signal(0),variant=signal("guide"),result=signal("Ready");
  const record=(v:string)=>()=>result.set(v);
  const move=(n:number)=>pos.set(Math.min(8,Math.max(0,pos()+n)));
  // The preview host alone owns remote navigation and Back.
  cleanup(keymap.bind({right:()=>cursor.set("19:30"),down:()=>move(1),up:()=>move(-1),escape:()=>variant.set("guide")}));
  const read=computed(():Guide=>{
    const mode=variant(),blank=mode==="empty",swap=mode==="swap";
    const next={title:"The open road",timeSpan:"20:00 – 20:45"};
    const rows=Array.from({length:blank?0:9},(_,i)=>{
      const id=(swap?"B":"A")+i;
      const name=i<2?"Orchard":"Studio "+(i+1);
      return {channel:name,title:i===2?"":"Evening "+(i+1),timeSpan:i===2?"":"19:00 – 20:00",
        focused:i===pos(),state:i===2?"gap":"title",playing:i===1,live:i!==2,
        startOffsetMinutes:i===2?undefined:cursor()==="19:25"?-25:-30,endOffsetMinutes:i===2?undefined:cursor()==="19:25"?35:30,next,
        select:i===3?undefined:record("Play "+id),menu:i===4?undefined:record("Menu "+id)};
    });
    const item=rows[pos()];
    const ctl={label:"",selected:false,focused:false,destructive:false};
    return {kind:"guide",keys:true,time:cursor(),theme:{accent:"#D9AD52",text:"#FFFFFF",muted:"#AAAAAA",background:"#000000"},
      channel:item?.channel??"",title:item?.title??"",source:"Local",timeSpan:item?.timeSpan??"",
      description:item?.title?"A journey through the valleys at sunset.":"",rows,next,covered:mode==="cover",
      state:blank?"empty":"ready",columnsOpen:false,columnsWidth:0,
      emptyMessage:"No stations",emptyAction:{...ctl,label:"Choose list",run:record("Choose")},
      groups:{...ctl,label:"Groups",run:record("Groups")},menu:ctl,now:{...ctl,label:"Now",run:record("Now")},
      earlier:record("Earlier"),later:record("Later"),rowsDown:record("Page"),rowDown:()=>move(1),rowUp:()=>move(-1),
      favorites:{...ctl,label:"Favorites",run:record("Favorites")},
      navigation:["Home","Live TV","Library"].map((label,i)=>({label,selected:i===1,icon:"",run:record("Go "+label)})),
      preview:{x:0,y:0,width:0,height:0,playing:false,focused:false}};
  });
  const snapshot=computed(()=>variant()==="snapshot");
  return <View style={{flex:1}}>
    <View style={{height:28,flexDirection:"row",gap:8}}>
      <Text>API {api}</Text><Text>{"event "+result()}</Text>
      {["guide","swap","cover","empty","snapshot"].map(v=>
        <View testID={v} onPress={()=>variant.set(v)}><Text>{v}</Text></View>)}
    </View>
    {snapshot()?views.guide(read()):mountedGuide(read)}
  </View>;
}
mount(Preview);
