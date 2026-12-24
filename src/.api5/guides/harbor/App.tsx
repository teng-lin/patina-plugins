import {keymap,computed,mount,signal,Text,View} from "nsh";
import type {Guide} from "patina-sdk";
import {mountedGuide,views} from "./Plugin";
function App(){
  const result=signal("Ready"), phase=signal(0), legacy=signal(false);
  // The preview owns D-pad movement just as the application would.
  const cursor=signal<number|null>(null);
  function move(by:number) {
    cursor.set(Math.min(8,Math.max(0,(cursor()??phase()%3)+by)));
  }
  keymap.bind({down:()=>move(1),up:()=>move(-1),right:()=>phase.set(phase()+1)});
  const act=(message:string)=>()=>result.set(message);
  const control=(label:string)=>({label,focused:false,selected:false,destructive:false,run:act(label)});
  const frame=computed(():Guide=>{
    const n=phase();
    const next={title:"Second hour",timeSpan:"14:00 – 15:00"};
    const rows=Array.from({length:n===4?0:9},(_,i)=>({
      channel:i<2?"Twin":"Station "+i, title:i===2?"":"Broadcast "+n+"."+i,
      state:i===2?"gap":"title",timeSpan:i===2?"":"13:00 – 14:00",live:i!==2,
      startOffsetMinutes:-12,endOffsetMinutes:48,focused:i===(cursor()??n%3),playing:i===1,next,
      select:i===3?undefined:act("Select "+n+"/"+i),menu:i===3?undefined:act("Menu "+n+"/"+i)
    }));
    const focus=rows.find(r=>r.focused);
    return {kind:"guide",time:"13:12",keys:true,rows,next,covered:n===3,
      theme:{background:"#000000",text:"#ffffff",accent:"#abcdef",muted:"#aaaaaa"},
      channel:focus?.channel||"",title:focus?.title||"",description:"An afternoon by the coast",source:"Demo",
      timeSpan:focus?.timeSpan||"",groups:control("Groups"),menu:control("Tools"),now:control("Now"),
      favorites:control("Favorites"),emptyMessage:n===4?"Empty guide":"",emptyAction:control("Refresh"),
      earlier:act("Past"),later:n===1?undefined:act("Future"),rowsUp:act("Previous"),rowsDown:act("More"),
      state:"ready",columnsOpen:false,columnsWidth:0,
      preview:{playing:false,focused:false,width:0,height:0,x:0,y:0}};
  });
  return <View style={{flex:1,backgroundColor:"#fff"}}>
    <View style={{height:28,flexDirection:"row",gap:14}}>
      <View testID="advance" onPress={()=>{cursor.set(null);phase.set((phase()+1)%5)}}><Text>Advance</Text></View>
      <View testID="legacy" onPress={()=>legacy.set(!legacy())}><Text>Snapshot</Text></View>
      <Text>{result()}</Text><Text>{"Phase "+phase()}</Text>
    </View>
    {()=>legacy()?views.guide(frame()):mountedGuide(frame)}
  </View>;
}
mount(App);
