import {test,expect,open} from "nsh/test";

const desktop=()=>open("./App.tsx",{width:1280,height:720,platform:"linux"});
test("visible five, pointer selection, duplicate names and new offers",async()=>{
  const a=await desktop();
  await a.waitFor("id:trial-guide");
  for(let i=0;i<5;i++){
    expect(a.layout("id:trial-row-"+i)?.clipped).toBe(false);
    expect(a.count("id:trial-row-"+i+" >> text:"+(i<2?"Orchard":"Studio "+(i+1)))).toBe(1);
  }
  const cell=a.layout("id:dusk-current-1")!, upcoming=a.layout("id:dusk-following-1")!, select=a.layout("id:trial-select-1")!;
  expect(Math.abs(cell.x+cell.width-select.x-select.width)<1).toBe(true);
  expect(Math.abs(cell.x+cell.width+4-upcoming.x)<1).toBe(true);
  expect(cell.width>180 && upcoming.width>180).toBe(true);
  await a.hover("id:trial-select-1");
  await a.press("id:trial-select-1");
  expect(a.texts()).toContain("event Play A1");
  await a.press("id:swap");
  await a.press("id:trial-select-1");
  expect(a.texts()).toContain("event Play B1");
  await a.rightClick("id:trial-select-0");
  expect(a.texts()).toContain("event Menu B0");
});
test("small guide, gap, absent commands and options",async()=>{
  const a=await open("./App.tsx",{width:640,height:480});
  expect(a.layout("id:trial-row-4")?.clipped).toBe(false);
  expect(a.enabled("id:dusk-prev")).toBe(false);
  expect(a.count("id:trial-select-3")).toBe(0);
  expect(a.count("id:trial-options-4")).toBe(0);
  expect(a.count("id:trial-row-2 >> text:No programme data")).toBe(1);
  await a.press("id:trial-select-2");
  expect(a.texts()).toContain("event Play A2");
  await a.press("id:trial-options-3");
  expect(a.texts()).toContain("event Menu A3");
});
test("tablet swipe cancels and a held offer cannot follow replacement",async()=>{
  const a=await open("./App.tsx",{width:1024,height:768,platform:"android"});
  const initial=a.layout("id:trial-row-2")!.y;
  await a.drag("id:trial-select-2",{y:-135},{hold:80});
  expect(a.texts()).toContain("event Ready");
  expect(a.layout("id:trial-row-2")!.y<initial).toBe(true);
  await a.dragAndHold("id:trial-select-2",{y:0},{hold:125});
  await a.press("id:swap");
  await a.drop();
  expect(a.texts()).toContain("event Ready");
  await a.longPress("id:trial-select-2");
  expect(a.texts()).toContain("event Menu B2");
});
test("cover withdraws metadata and commands, Back restores, empty recovery",async()=>{
  const a=await desktop();
  await a.press("id:cover");
  expect(a.count("id:trial-options-0")).toBe(0);
  expect(a.count("id:trial-select-0")).toBe(0);
  expect(a.count("text:Orchard")).toBe(0);
  await a.keyboard.press("escape");
  await a.waitFor("id:trial-select-0");
  await a.press("id:empty");
  expect(a.texts()).toContain("No stations");
  expect(a.count("id:trial-row-0")).toBe(0);
  await a.press("id:dusk-empty");
  expect(a.texts()).toContain("event Choose");
});
test("host Up and Down move and reveal focus",async()=>{
  const a=await desktop();
  for(let n=1;n<=8;n++){
    await a.keyboard.press("down");
    expect(a.count("id:trial-focus >> text:"+(n===1?"Orchard":"Studio "+(n+1)))).toBe(1);
  }
  expect(a.layout("id:trial-row-8")?.clipped).toBe(false);
  await a.keyboard.press("up");
  expect(a.count("id:trial-focus >> text:Studio 8")).toBe(1);
});
test("toolbar, list, route and snapshot actions",async()=>{
  const a=await desktop();
  for(const [id,value] of [["groups","Groups"],["now","Now"],["earlier","Earlier"],["later","Later"],["next","Page"],["list-0","Favorites"],["route-2","Go Library"]]){
    await a.press("id:dusk-"+id);
    expect(a.texts()).toContain("event "+value);
  }
  await a.press("id:snapshot");
  await a.press("id:trial-select-0");
  expect(a.texts()).toContain("event Play A0");
});

test("a fresh cursor reveals the same station after a touch scroll",async()=>{
  const a=await open("./App.tsx",{width:1024,height:680,platform:"android"});
  await a.drag("id:trial-select-2",{y:-176},{hold:150});
  expect(a.layout("id:trial-row-0")?.clipped).toBe(true);
  await a.keyboard.press("right");
  await a.waitFor("text:19:30");
  expect(a.count("id:trial-focus >> text:Orchard")).toBe(1);
  expect(a.layout("id:trial-row-0")?.clipped).toBe(false);
  expect(a.texts()).toContain("event Ready");
});

test("pending selection cannot cross a cover or dispatch after Back",async()=>{
  const a=await open("./App.tsx",{width:1024,height:768,platform:"android"});
  await a.dragAndHold("id:trial-select-1",{y:0},{hold:170});
  await a.press("id:cover");
  expect(a.count("id:trial-select-1")).toBe(0);
  await a.keyboard.press("escape");
  await a.waitFor("id:trial-select-1");
  await a.drop();
  expect(a.texts()).toContain("event Ready");
  await a.press("id:trial-select-1");
  expect(a.texts()).toContain("event Play A1");
});
