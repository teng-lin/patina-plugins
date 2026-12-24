import {open,expect,test} from "nsh/test";

for(const [width,height] of [[1280,720],[640,480],[1024,768],[768,1024]]){
  test("Harbor live guide "+width,async()=>{
    const app=await open("./App.tsx",{width,height});
    const step=async(id:string,text:string)=>{
      await app.press("id:"+id);
      expect(app.texts()).toContain(text);
    };
    await app.waitFor("id:trial-guide");
    for(let i=0;i<9;i++){
      const within="id:trial-row-"+i+" >> ";
      expect(app.count(within+"text:"+(i<2?"Twin":"Station "+i))).toBe(1);
      if(i!==2) expect(app.count(within+"text:Broadcast 0."+i)).toBe(1);
      if(i!==3){
        expect(app.count(within+"id:trial-select-"+i)).toBe(1);
        expect(app.count(within+"id:trial-options-"+i)).toBe(1);
      }
    }
    expect(app.count("id:trial-focus >> text:Twin")).toBe(1);
    expect(app.count("id:trial-row-2 >> text:Schedule unavailable")).toBe(1);
    expect(app.count("id:trial-select-3")).toBe(0);
    expect(app.count("id:trial-options-3")).toBe(0);
    await step("trial-select-0","Select 0/0");
    await step("trial-options-1","Menu 0/1");
    await step("harbor-groups","Groups");
    await step("harbor-now","Now");
    await step("harbor-earlier","Past");
    await step("harbor-later","Future");
    await step("advance","Phase 1");
    await step("trial-select-1","Select 1/1");
    await step("advance","Phase 2");
    await app.waitFor("id:trial-focus >> text:Station 2");
    await step("trial-select-2","Select 2/2");
    await step("advance","Phase 3");
    expect(app.count("id:trial-select-1")).toBe(0);
    expect(app.count("id:trial-options-1")).toBe(0);
    expect(app.texts().includes("Twin")).toBe(false);
    expect(app.count("id:harbor-now")).toBe(0);
    await step("advance","Empty guide");
    await step("harbor-empty","Refresh");
    await step("advance","Phase 0");
    await step("legacy","Broadcast 0.0");
    await step("trial-options-0","Menu 0/0");
    await step("trial-select-1","Select 0/1");
  });
}

test("five unobscured rows, mouse hover, long press and frame-driven remote focus",async()=>{
  const app=await open("./App.tsx",{width:1280,height:720,platform:"linux"});
  await app.waitFor("id:trial-row-4");
  for(let i=0;i<5;i++){
    const row=app.layout("id:trial-row-"+i)!;
    expect(row.clipped).toBe(false);
    expect(row.hidden).toBe(false);
    expect(row.y+row.height<=720).toBe(true);
  }
  await app.hover("id:trial-select-0");
  expect(app.texts()).toContain("Ready");
  await app.longPress("id:trial-select-1");
  expect(app.texts()).toContain("Menu 0/1");
  for(let i=1;i<=8;i++){
    await app.keyboard.press("down");
    expect(app.count("id:trial-focus >> text:"+(i===1?"Twin":"Station "+i))).toBe(1);
  }
  await app.waitFor("id:trial-row-8");
  expect(app.layout("id:trial-row-8")?.clipped).toBe(false);
  await app.keyboard.press("up");
  expect(app.count("id:trial-focus >> text:Station 7")).toBe(1);
  expect(app.texts()).toContain("Menu 0/1");
});

test("held row and Options gestures retire when an identical channel is republished",async()=>{
  const app=await open("./App.tsx",{width:1280,height:720,platform:"linux"});
  await app.waitFor("id:trial-select-0");
  for(const [i,target] of ["trial-select-0","trial-options-0"].entries()){
    await app.dragAndHold("id:"+target,{x:0,y:0},{hold:80});
    await app.keyboard.press("right");
    await app.waitFor("text:Phase "+(i+1));
    await app.drop();
    expect(app.texts()).toContain("Ready");
  }
  await app.press("id:trial-options-0");
  expect(app.texts()).toContain("Menu 2/0");
});

test("touch travel cancels selection and unavailable time movement stays disabled",async()=>{
  const app=await open("./App.tsx",{width:640,height:480,platform:"android"});
  await app.waitFor("id:trial-select-1");
  await app.drag("id:trial-select-1",{y:-54});
  expect(app.texts()).toContain("Ready");
  await app.press("id:advance");
  expect(app.accessibility("id:harbor-later")?.disabled).toBe(true);
  await app.press("id:harbor-down");
  expect(app.texts()).toContain("More");
});

test("a stationary hold released on the same offer actually dispatches",async()=>{
  const app=await open("./App.tsx",{width:1280,height:720,platform:"linux"});
  await app.waitFor("id:trial-select-0");
  for(const [target,expected] of [["trial-select-0","Select 0/0"],["trial-options-0","Menu 0/0"]]){
    await app.dragAndHold("id:"+target,{x:0,y:0},{hold:80});
    await app.drop();
    expect(app.texts()).toContain(expected);
  }
});
