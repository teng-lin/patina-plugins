import { effect, untracked, View, windowSize, Image, Text, signal, Scroll } from "nsh";
import type { ViewRef, ScrollRef } from "nsh";
import type { Guide } from "patina-sdk";
import { type LiveGuide, gJoin, gListing, routeButton } from "../../shared/guide";
import { panWatch, unlessPanned } from "../../shared/touch";
import { gReveal, gPill, gStep, gLine, gTile, compactTab } from "./controls";
import { gHash, nearby } from "./data";
import { mPhoto } from "./media";
import { gInk, gText, gMuted, mFill, shelfGap } from "./theme";
import { byTouch, createGlide, glideStopper, shelfWheel } from "./touch";

export function homeFacts(f: Guide) {
  const { width, height } = windowSize();
  const wide = width - f.columnsWidth >= 820;
  const current = f.rows.find((row) => row.focused);
  const nav = f.navigation ?? [];
  const cardWidth = wide ? Math.round(Math.min(270, Math.max(146, width * 0.14))) : 142;
  const short = height < 610;
  const heroHeight = short ? 148 : wide ? Math.max(240, height * 0.57) : Math.max(216, Math.min(540, height * 0.41));
  const listing = gListing(current);
  const title =
    current?.state === "unavailable"
      ? "Unavailable"
      : listing.title || current?.channel || f.groups.label;
  const openGuide = f.switchPage;
  const browsingMenu = !!(
    f.destinationFocus ||
    f.listFocus ||
    f.addPlaylist?.focused
  );
  const list = f.favorites?.run
    ? f.favorites
    : f.allChannels?.run
      ? f.allChannels
      : undefined;
  const listID = f.favorites?.run ? "uhf-home-favorites" : "uhf-home-all";
  const addRef = gReveal(!!f.addPlaylist?.focused);
  const listRef = gReveal(!!f.listFocus);
  // Every entry fits when 44 pt rows can. A longer menu scrolls.
  const entries = 1 + nav.length + (list ? 1 : 0) + (f.addPlaylist ? 1 : 0);
  const head = height < 860 ? 6 : 16;
  const room = height - 36 - 24 - 30 - 2 * head;
  const gap = room / entries >= 49 ? 5 : 2;
  const row = Math.max(44, Math.min(width * 0.034, room / entries - gap));
  const menu = {head, gap, row, text: Math.max(16, Math.min(18, row * 0.42))};
  return {menu,f,width,height,wide,current,nav,cardWidth,short,heroHeight,listing,title,openGuide,browsingMenu,list,listID,addRef,listRef};
}

// Keep the page, shelf and route mounted. Cards still retire with each offer.
export function mountedHome(read: LiveGuide) {
  const first = untracked(read);
  const { wide, short, heroHeight, cardWidth } = untracked(()=>homeFacts(first));
  let page: ScrollRef | null = null;
  let shelf: ScrollRef | null = null;
  // A touch repaint must neither reset the page nor reveal the shelf through it.
  const native = byTouch();
  const follow = (f: Guide) => !native || f.keys || f === first;
  // The shelf moves by whole cards, so its first card is never cut off beside
  // the menu. The room left after the last card lets the end stop there too.
  const pitch = cardWidth + 6 + shelfGap;
  const shelfWidth = signal(0);
  const cardsShown = () => Math.max(1, Math.floor((shelfWidth() + shelfGap) / pitch));
  const endRoom = () => Math.max(0, shelfWidth() + shelfGap - cardsShown() * pitch);
  const leading = (f: Guide) => Math.max(0, f.rows.findIndex(row => row.focused) + 1 - cardsShown());
  effect(() => {
    const f = read();
    const x = leading(f) * pitch;
    if (!follow(f)) return;
    page?.scrollTo({y:0,animated:false});
    shelf?.scrollTo({x,animated:false});
  });
  const glide = native ? createGlide(read, "x", () => pitch) : undefined;
  const wheel = shelfWheel(read);
  // Home has no picture: the page covers the player, so the menu has the whole
  // height. The one video surface stays where it is, playing behind the page.
  const navWidth = () => Math.max(212, Math.min(256, windowSize().width * 0.18));
  const shelfHeight = cardWidth * 0.48 + 80;
  // Only the drawing side differs: a finger drags the cards, a wheel steps them.
  const shelfFrame = (cards: any) => glide ? (
    <View testID="uhf-shelf" {...glide.pan} {...panWatch} panActivation={{ activeOffsetX: 10, failOffsetY: 10 }}
      onLayout={(e) => glide.measure(e.bounds.size.width)} style={{ height: shelfHeight, overflow: "hidden" }}>
      <View style={{ flexDirection: "row", gap: shelfGap, left: -glide.along() }}>{cards}</View>
      {glideStopper(glide)}
    </View>
  ) : (
    <View testID="uhf-shelf" onWheel={wheel} onLayout={(e) => shelfWidth.set(e.bounds.size.width)}>
      <Scroll horizontal scrollable={false} ref={(node) => { shelf = node; }} style={{ height: shelfHeight }}
        contentStyle={{ flexDirection: "row", gap: shelfGap, paddingRight: endRoom() }}>{cards}</Scroll>
    </View>
  );
  const part = (draw: (h: ReturnType<typeof homeFacts>) => any) => () => draw(homeFacts(read()));
  return (
    <View
      testID="uhf-guide"
      style={{
        flex: 1,
        minHeight: 0,
        marginLeft: first.columnsWidth,
      }}
    >
      <View style={{...mFill,pointerEvents:"none",backgroundColor:"#060508"}} />
{part(({current})=>
      mPhoto(current?.channel ? gHash(current.channel) % 7 : 0, [
        "linear-gradient(to bottom, #15090122 0%, #18080255 38%, #060508ED 77%, #060508 100%)",
        "linear-gradient(to right, #130909B0 0%, #29140B66 48%, #13050900 100%)",
      ])
)}
      <View style={{ flex: 1, minHeight: 0, flexDirection: "row" }}>
{part(({f,height,wide,nav,openGuide,list,listID,addRef,listRef,menu})=><>
          {wide && nav.length ? (
            <Scroll scrollbar={false}
              style={{ width: navWidth(), flexShrink: 0, marginLeft: 18, marginVertical: 18 }}>
            <View
              style={{
                minHeight: height - 36,
                backgroundColor: "#1F191ACC",
                borderColor: "#FFFFFF22",
                borderWidth: 1,
                borderRadius: 26,
                padding: 12,
                gap: menu.gap,
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  paddingHorizontal: 18,
                  paddingVertical: menu.head,
                }}
              >
                <Text style={{ fontSize: 24, fontWeight: "900", color: gText }}>
                  PATINA
                </Text>
                {gLine(f.time, 15)}
              </View>
              <View
                accessible
                role="button"
                accessibilityLabel="Home"
                testID="uhf-home-reset"
                onPress={f.home}
                hoverStyle={{ opacity: 0.84 }}
                style={{
                  height: menu.row,
                  minHeight: 44,
                  borderRadius: 34,
                  paddingHorizontal: 18,
                  backgroundColor: "#FFFFFF18",
                  flexDirection: "row",
                  gap: 16,
                  alignItems: "center",
                }}
              >
                {gLine("⌂", 23, gText)}
                {gLine(
                  "Home",
                  menu.text,
                  gText,
                )}
              </View>
              {nav.map((item, n) => {
                const active = f.destinationFocus === n + 1;
                const reveal = gReveal(active);
                const color = active ? gInk : "#E1DCDB";
                const button = (
                  <View
                    accessible
                    role="button"
                    testID={"uhf-home-nav-" + n}
                    accessibilityLabel={item.label}
                    onPress={item.selected ? openGuide : item.run}
                    ref={reveal.ref}
                    onLayout={reveal.onLayout}
                    hoverStyle={{ opacity: 0.76 }}
                    style={{
                      backgroundColor: active ? gText : "transparent",
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 12,
                      height: menu.row,
                      minHeight: 44,
                      borderRadius: 34,
                      paddingHorizontal: 18,
                    }}
                  >
                    <Image
                      src={item.icon}
                      style={{ width: 20, height: 20, tintColor: color }}
                    />
                    <View
                      testID={active ? "uhf-nav-focus" : undefined}
                      style={{ flex: 1, minWidth: 0 }}
                    >
                      {gLine(item.label, menu.text, color)}
                    </View>
                  </View>
                );
                return n === 0 ? (
                  <View style={{ gap: menu.gap }}>
                    {button}
                    {list ? (
                      <View
                        testID={listID}
                        accessible
                        role="button"
                        accessibilityLabel={list.label}
                        onPress={list.run}
                        ref={listRef.ref}
                        onLayout={listRef.onLayout}
                        hoverStyle={{ opacity: 0.76 }}
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 12,
                          minHeight: 44,
                          height: menu.row,
                          paddingHorizontal: 18,
                          borderRadius: 28,
                          backgroundColor: f.listFocus ? gText : "transparent",
                        }}
                      >
                        {gLine(
                          f.favorites?.run ? "♥" : "☷",
                          21,
                          f.listFocus ? gInk : gText,
                        )}
                        {gLine(
                          list.label,
                          menu.text,
                          f.listFocus ? gInk : gText,
                        )}
                      </View>
                    ) : null}
                  </View>
                ) : (
                  button
                );
              })}
              {f.addPlaylist ? (
                <View
                  testID="uhf-add-playlist"
                  accessible
                  role="button"
                  accessibilityLabel={f.addPlaylist.label}
                  onPress={f.addPlaylist.run}
                  ref={addRef.ref}
                  onLayout={addRef.onLayout}
                  hoverStyle={{ opacity: 0.76 }}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    minHeight: 44,
                    height: menu.row,
                    paddingHorizontal: 18,
                    borderRadius: 28,
                    backgroundColor: f.addPlaylist.focused
                      ? gText
                      : "transparent",
                  }}
                >
                  {gLine("＋", 20, f.addPlaylist.focused ? gInk : gText)}
                  {gLine(
                    f.addPlaylist.label,
                    menu.text,
                    f.addPlaylist.focused ? gInk : gText,
                  )}
                </View>
              ) : null}
            </View>
            </Scroll>
          ) : null}
</>)}
      <Scroll
        ref={(node) => { page = node; }}
        style={{ flex: 1, minWidth: 0, minHeight: 0 }}
        contentStyle={{ padding: wide ? 18 : 10, paddingLeft: wide ? 32 : 10 }}
      >
          <View style={{ flex: 1, minWidth: 0, gap: short ? 8 : 12 }}>
{part(({f,width,height,wide,current,nav,cardWidth,short,heroHeight,listing,title,openGuide,browsingMenu,list,listID,addRef,listRef})=><>
            {!wide ? (
              <View style={{height:48,flexDirection:"row",alignItems:"center",justifyContent:"space-between",paddingHorizontal:8}}>
                <Text accessible role="header" style={{fontSize:26,fontWeight:"800",color:gText}}>Home</Text>
                {gLine(f.time,15,gText)}
              </View>
            ) : null}
</>)}
            <View
              style={{
                minHeight: heroHeight,
                justifyContent: "flex-end",
                gap: short ? 4 : 12,
                paddingBottom: short ? 0 : 12,
                paddingLeft: 6,
              }}
            >
{part(({f,width,height,wide,current,nav,cardWidth,short,heroHeight,listing,title,openGuide,browsingMenu,list,listID,addRef,listRef})=><>
              <View
                style={{
                  alignSelf: "flex-start",
                  borderRadius: 9,
                  backgroundColor: "#150F0E99",
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                }}
              >
                {gLine(
                  f.favorite && f.favorites
                    ? f.favorites.label
                    : listing.live
                      ? "Live"
                      : "TV",
                  16,
                  gText,
                )}
              </View>
              {title ? (
                <Text
                  style={{
                    color: gText,
                    fontSize: short ? 26 : wide ? Math.min(74, width * 0.046) : 32,
                    fontWeight: "900",
                    numberOfLines: 2,
                    textOverflow: "ellipsis",
                  }}
                >
                  {title}
                </Text>
              ) : null}
              {gLine(
                gJoin([
                  listing.title ? current?.channel || "" : "",
                  listing.timeSpan,
                  f.favorite && listing.live ? "Live" : "",
                ]),
                16,
                gText,
              )}
              {!short && listing.title && f.description ? (
                <Text
                  style={{
                    maxWidth: 620,
                    color: "#EEE9E9",
                    fontSize: 16,
                    numberOfLines: 3,
                    textOverflow: "ellipsis",
                  }}
                >
                  {f.description}
                </Text>
              ) : null}
</>)}
              <View
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  gap: 7,
                  paddingTop: 8,
                }}
              >
{part(({f,width,height,wide,current,nav,cardWidth,short,heroHeight,listing,title,openGuide,browsingMenu,list,listID,addRef,listRef})=><>
                {current?.select ? (
                  <View
                    testID="uhf-home-primary"
                    accessible
                    role="button"
                    accessibilityLabel={
                      current.live ? "Watch live" : "Open program"
                    }
                    onPress={current.select}
                    onContextMenu={current.menu}
                    onLongPress={current.menu}
                    hoverStyle={{ opacity: 0.82 }}
                    style={{
                      backgroundColor: browsingMenu ? "#FFFFFF26" : "#F03255",
                      borderRadius: 32,
                      height: wide ? 56 : 46,
                      width: wide ? 220 : 154,
                      justifyContent: "center",
                      alignItems: "center",
                    }}
                  >
                    <Text
                      style={{
                        color: gText,
                        fontSize: wide ? 20 : 16,
                        fontWeight: "700",
                      }}
                    >
                      {current.live ? "▶   Watch live" : "More info"}
                    </Text>
                  </View>
                ) : null}
                {gStep("uhf-guide-preview", "Open player", f.preview.open)}
</>)}
                {routeButton(read, f => f.switchPage, (run, keys) => gPill("uhf-home-guide", "TV Guide", run, undefined, "TV Guide", 13, keys))}
{part(({f,width,height,wide,current,nav,cardWidth,short,heroHeight,listing,title,openGuide,browsingMenu,list,listID,addRef,listRef})=><>
                {gStep("uhf-home-menu", "•••", current?.menu, "Channel options")}
</>)}
              </View>
            </View>
{part(({f,width,height,wide,current,nav,cardWidth,short,heroHeight,listing,title,openGuide,browsingMenu,list,listID,addRef,listRef})=><>
            <View
              style={{
                alignSelf: "center",
                flexDirection: "row",
                backgroundColor: "#00000080",
                borderRadius: 12,
                gap: 8,
                padding: 7,
              }}
            >
              {nearby(f.rows).map((row) => (
                <View
                  testID="uhf-home-dot"
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: 4,
                    backgroundColor: row.focused ? gText : "#FFFFFF60",
                  }}
                />
              ))}
            </View>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                paddingRight: wide ? 30 : 0,
                gap: 6,
              }}
            >
              <View accessible role="button" accessibilityLabel={f.groups.label || "Channels"}
                onPress={f.groups.run} hoverStyle={{opacity:0.76}}
                style={{ flex: 1, minWidth: 0, minHeight:44, justifyContent:"center" }}>
                {gLine(f.groups.label || "Channels", wide ? 22 : 17, "#D6D1D1")}
              </View>
              {gStep(
                "uhf-guide-groups",
                "View all",
                f.groups.run,
                "Channel groups",
              )}
            </View>
</>)}
            <View testID="uhf-shelf-pages" accessible role="adjustable" accessibilityLabel="Channels"
              accessibilityValue={{ text: read().channel }}
              accessibilityActions={[{ name: "increment", label: "More channels" }, { name: "decrement", label: "Previous channels" }]}
              onAccessibilityAction={(e) => (e.actionName === "increment" ? read().rowsDown : read().rowsUp)?.()}
              style={{ height: 1, marginBottom: -1 }} />
            {shelfFrame(<>
              {part(({f,browsingMenu}) => f.rows.map((row, n) => {
                const item = gListing(row);
                const focused = row.focused && !browsingMenu;
                let card: ViewRef | null = null;
                // New cards have no measured place yet, so the leading
                // one aligns itself once it is laid out. A finger moves them itself.
                const settle = () => {
                  if (!follow(f)) return;
                  if (native ? focused : n === untracked(() => leading(f)))
                    card?.reveal({horizontal:native?"nearest":"start",vertical:"nearest",animated:false});
                };
                return (
                  <View
                    testID={"uhf-guide-" + n}
                    accessible
                    role={row.select ? "button" : undefined}
                    accessibilityLabel={
                      gJoin([row.channel, item.title, item.timeSpan]) ||
                      "Unavailable"
                    }
                    onPress={unlessPanned(row.select)}
                    onContextMenu={row.menu}
                    onLongPress={unlessPanned(row.menu)}
                    hoverStyle={{ borderColor: "#FFFFFFBB" }}
                    ref={(node) => { card = node; }}
                    onLayout={settle}
                    style={{
                      width: cardWidth + 6,
                      borderRadius: 15,
                      borderWidth: 3,
                      borderColor:
                        row.focused && !browsingMenu ? gText : "transparent",
                      backgroundColor:
                        row.focused && !browsingMenu ? gText : "#242326",
                      overflow: "hidden",
                    }}
                  >
                    {gTile(row, cardWidth, cardWidth * 0.48)}
                    <View
                      testID={row.focused ? "uhf-home-focus" : undefined}
                      style={{ padding: 9, gap: 2 }}
                    >
                      {gLine(
                        row.state === "unavailable"
                          ? "Unavailable"
                          : item.title || row.channel,
                        15,
                        row.focused && !browsingMenu ? gInk : gText,
                      )}
                      {gLine(
                        item.title ? row.channel : "",
                        13,
                        row.focused && !browsingMenu ? "#464446" : gMuted,
                      )}
                    </View>
                  </View>
                );
              }))}
            </>)}
{part(({current})=><>
            {current?.next.title
              ? gLine(
                  gJoin(["Next", current.next.timeSpan, current.next.title]),
                  16,
                  gText,
                )
              : null}
</>)}
          </View>
      </Scroll>
      </View>
{part(({f,width,height,wide,current,nav,cardWidth,short,heroHeight,listing,title,openGuide,browsingMenu,list,listID,addRef,listRef})=><>
      {!wide && nav.length ? (
        <Scroll horizontal scrollbar={false} testID="uhf-home-tabs"
          style={{height:76,flexShrink:0,backgroundColor:"#141417F5",borderTopWidth:1,borderColor:"#FFFFFF1F"}}
          contentStyle={{paddingHorizontal:10,paddingVertical:8,gap:4,flexDirection:"row"}}>
          {compactTab("uhf-home-reset","Home","⌂",f.home,false,!browsingMenu)}
          {nav.map((item,n)=>{
            const tab = compactTab("uhf-home-nav-"+n,item.label,
              <Image src={item.icon} style={{width:21,height:21,tintColor:f.destinationFocus===n+1?gInk:gText}}/>,
              item.selected ? openGuide : item.run, f.destinationFocus===n+1);
            return n===0 && list ? (
              <View style={{flexDirection:"row",gap:4}}>
                {tab}
                {compactTab(listID,list.label,f.favorites?.run?"♥":"☷",list.run,!!f.listFocus)}
              </View>
            ) : tab;
          })}
          {f.addPlaylist ? compactTab("uhf-add-playlist",f.addPlaylist.label || "Add playlist",
            "＋",f.addPlaylist.run,!!f.addPlaylist.focused) : null}
        </Scroll>
      ) : null}
</>)}
    </View>
  );
}
