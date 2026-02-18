/* MÈO BOOM! Party 10 - offline PWA (single-device pass-and-play)
   Notes: This is an original game inspired by the *mechanic* of avoid-the-bomb card games.
*/

const $ = (id) => document.getElementById(id);
const SKEY = "meoboom_party10_save_v1";

const MODE = {
  classic: {
    label: "Bộ 1: Mèo Boom",
    peekCount: 3,
    deckSpec(players){
      const boom = players - 1;
      const defuse = Math.max(8, Math.ceil(players)); // 10p -> 10
      const base = [
        ["SOI", 8],
        ["XAO", 6],
        ["NE", 8],
        ["DAO", 6],
        ["CUOPN", 8],
        ["TAN2", 5],
        ["COMBO", 10],
        ["RAC", 20],
      ];
      return { boom, defuse, base };
    }
  },
  space: {
    label: "Bộ 2: Mèo Vũ Trụ",
    peekCount: 5,
    deckSpec(players){
      const boom = players - 1;
      const defuse = Math.max(8, Math.ceil(players));
      const base = [
        ["RADAR", 8],
        ["TOC", 6],
        ["DICH", 6],
        ["TAN3", 5],
        ["HUT", 8],
        ["NGUOC", 6],
        ["BIEN", 12],
        ["RAC", 20],
      ];
      return { boom, defuse, base };
    }
  }
};

// Card definitions (original names & Vietnamese descriptions)
const CARD = {
  // shared
  BOOM: { name:"Mèo Boom 💥", tag:"Boom", desc:"Nếu rút trúng mà KHÔNG có Gỡ Boom → bạn bị loại khỏi ván." },
  DEFUSE: { name:"Gỡ Boom 🧯", tag:"Phòng thủ", desc:"Dùng ngay khi rút trúng Boom để sống sót. Sau đó, bạn đặt Boom lại vào chồng bài (trên/giữa/dưới)." },

  // classic
  SOI: { name:"Soi 3 Lá 👀", tag:"Xem", desc:"Xem 3 lá trên cùng của chồng bài." },
  XAO: { name:"Xáo Trộn 🔀", tag:"Trộn", desc:"Xáo trộn toàn bộ chồng bài." },
  NE:  { name:"Né Lượt 🛑", tag:"Bỏ lượt", desc:"Bỏ qua lượt của bạn (KHÔNG cần rút bài)." },
  DAO: { name:"Đảo Chiều 🔁", tag:"Đổi chiều", desc:"Đổi chiều chơi (thuận ↔ ngược)." },
  CUOPN:{ name:"Cướp Ngẫu Nhiên 🎯", tag:"Cướp", desc:"Chọn 1 người chơi còn sống → lấy ngẫu nhiên 1 lá từ họ." },
  TAN2:{ name:"Chỉ Định Rút 2 🧠", tag:"Tấn công", desc:"Người kế tiếp phải rút 2 lá thay vì 1 trong lượt của họ." },
  COMBO:{ name:"Bộ Đôi 🐾🐾", tag:"Combo", desc:"Đánh 2 lá 'Bộ Đôi' để lấy 1 lá bạn chọn ngẫu nhiên từ 1 người chơi khác." },
  RAC:{ name:"Mèo Tấu Hài 😺", tag:"Rác", desc:"Không có tác dụng. Giữ để bluff hoặc làm mồi combo (nếu luật nhóm bạn cho phép)." },

  // space
  RADAR:{ name:"Radar Vũ Trụ 👁", tag:"Xem", desc:"Xem 5 lá trên cùng của chồng bài." },
  TOC:{ name:"Tăng Tốc 🚀", tag:"Thêm lượt", desc:"Bạn được thêm 1 hành động rút (tối đa: vẫn phải rút 1 lá để kết thúc lượt)." },
  DICH:{ name:"Dịch Chuyển 🌀", tag:"Xáo", desc:"Đảo vị trí ngẫu nhiên 3 lá trên cùng của chồng bài." },
  TAN3:{ name:"Tấn Công 3 ⚡", tag:"Tấn công", desc:"Người kế tiếp phải rút 3 lá trong lượt của họ." },
  HUT:{ name:"Hút Bài 🧲", tag:"Cướp", desc:"Chọn 1 người chơi → bạn chọn 1 lá bất kỳ từ tay họ để lấy." },
  NGUOC:{ name:"Đảo Ngược Thời Gian ⏪", tag:"Đặc biệt", desc:"Lượt quay lại người vừa chơi (họ chơi ngay)." },
  BIEN:{ name:"Biến Hình 🎭", tag:"Wildcard", desc:"Chọn biến thành 1 lá hành động bất kỳ (không biến thành Boom)." },
};

function nowHHMM(){
  const d = new Date();
  return d.toLocaleTimeString('vi-VN', {hour:'2-digit', minute:'2-digit'});
}

function shuffle(arr){
  for(let i=arr.length-1;i>0;i--){
    const j = Math.floor(Math.random()*(i+1));
    [arr[i],arr[j]] = [arr[j],arr[i]];
  }
  return arr;
}

function deepCopy(obj){ return JSON.parse(JSON.stringify(obj)); }

let state = null;
let deferredPrompt = null;

function log(msg, cls=""){
  const entry = { t: nowHHMM(), msg, cls };
  state.log.unshift(entry);
  renderLog();
  save();
}

function save(){
  try{ localStorage.setItem(SKEY, JSON.stringify(state)); }catch(e){}
}

function load(){
  try{
    const raw = localStorage.getItem(SKEY);
    if(!raw) return null;
    return JSON.parse(raw);
  }catch(e){ return null; }
}

function clearSave(){
  localStorage.removeItem(SKEY);
}

function alivePlayers(){
  return state.players.filter(p=>p.alive);
}

function currentPlayer(){
  return state.players[state.turnIndex];
}

function nextAliveIndex(fromIndex, step){
  const n = state.players.length;
  let idx = fromIndex;
  for(let tries=0; tries<n; tries++){
    idx = (idx + step + n) % n;
    if(state.players[idx].alive) return idx;
  }
  return fromIndex;
}

function buildDeck(players, modeKey){
  const m = MODE[modeKey];
  const spec = m.deckSpec(players);

  const deck = [];
  // Add base cards (excluding BOOM and DEFUSE)
  spec.base.forEach(([k, count])=>{
    for(let i=0;i<count;i++) deck.push({ key:k, id: crypto.randomUUID() });
  });

  // add BOOM and DEFUSE later per rules
  const boomCards = [];
  for(let i=0;i<spec.boom;i++) boomCards.push({ key:"BOOM", id: crypto.randomUUID() });

  const defuseCards = [];
  for(let i=0;i<spec.defuse;i++) defuseCards.push({ key:"DEFUSE", id: crypto.randomUUID() });

  shuffle(deck);
  return { deck, boomCards, defuseCards };
}

function deal(){
  // everyone gets 7 + 1 DEFUSE
  const players = state.players.length;

  // Give each player a DEFUSE from pool
  for(const p of state.players){
    p.hand = [];
    p.alive = true;
    p.mustDraw = 1;
    p.extraDrawThisTurn = 0;
  }

  // Each player gets 1 DEFUSE guaranteed
  for(const p of state.players){
    const card = state.defusePool.pop();
    p.hand.push(card);
  }

  // Deal 7 cards from deck
  for(let r=0;r<7;r++){
    for(const p of state.players){
      p.hand.push(state.deck.pop());
    }
  }

  // Add remaining DEFUSE + BOOM into deck and shuffle
  state.deck.push(...state.defusePool);
  state.deck.push(...state.boomPool);
  state.defusePool = [];
  state.boomPool = [];
  shuffle(state.deck);

  save();
}

function newGame(playerCount, modeKey){
  const { deck, boomCards, defuseCards } = buildDeck(playerCount, modeKey);
  state = {
    version: 1,
    modeKey,
    direction: 1, // 1 forward, -1 backward
    startedAt: Date.now(),
    players: Array.from({length: playerCount}, (_,i)=>({
      name: `Người ${i+1}`,
      alive: true,
      hand: [],
      mustDraw: 1,
      extraDrawThisTurn: 0,
    })),
    turnIndex: 0,
    deck,
    boomPool: boomCards,
    defusePool: defuseCards,
    selectedCardId: null,
    log: []
  };
  deal();
  log(`Bắt đầu ván mới (${MODE[modeKey].label}) • ${playerCount} người chơi.`);
  renderAll();
  showGame();
}

function renderPills(){
  $("pillMode").textContent = MODE[state.modeKey].label;
  $("pillPlayers").textContent = `Người chơi: ${state.players.length}`;
  $("pillAlive").textContent = `Còn sống: ${alivePlayers().length}`;
}

function renderTurn(){
  const p = currentPlayer();
  $("turnTitle").textContent = `Lượt: ${p.name}${p.alive ? "" : " (đã loại)"}`;
  const stepTxt = state.direction === 1 ? "thuận" : "ngược";
  let sub = `Chiều chơi: ${stepTxt}. `;
  sub += `Bạn cần rút ${p.mustDraw} lá để kết thúc lượt.`;
  if(p.extraDrawThisTurn>0) sub += ` (Có +${p.extraDrawThisTurn} rút thêm từ Tăng Tốc)`;
  $("turnSub").textContent = sub;

  $("deckCount").textContent = state.deck.length;
  $("btnDraw").disabled = !p.alive || state.deck.length===0;
  $("btnEndTurn").disabled = !p.alive;
}

function renderHand(){
  const p = currentPlayer();
  const handEl = $("hand");
  handEl.innerHTML = "";

  // group counts by key for quick display
  const cards = p.hand.map(c=>{
    const def = CARD[c.key] || {name:c.key, desc:""};
    return {...c, def};
  });

  cards.forEach(c=>{
    const div = document.createElement("div");
    div.className = "cardItem" + (state.selectedCardId===c.id ? " selected":"");
    div.dataset.id = c.id;

    const badge = document.createElement("div");
    badge.className = "badge";
    badge.textContent = c.def.tag || "Thẻ";
    div.appendChild(badge);

    const name = document.createElement("div");
    name.className = "name";
    name.textContent = c.def.name;
    div.appendChild(name);

    const desc = document.createElement("div");
    desc.className = "desc";
    desc.textContent = c.def.desc;
    div.appendChild(desc);

    let pressTimer = null;
    div.addEventListener("touchstart", ()=>{
      pressTimer = setTimeout(()=>showCard(c.key), 500);
    }, {passive:true});
    div.addEventListener("touchend", ()=>{
      if(pressTimer) clearTimeout(pressTimer);
      pressTimer = null;
    });

    div.addEventListener("click", ()=>{
      state.selectedCardId = (state.selectedCardId===c.id) ? null : c.id;
      renderHand();
      save();
    });

    handEl.appendChild(div);
  });
}

function renderLog(){
  const el = $("log");
  el.innerHTML = "";
  state.log.slice(0,60).forEach(e=>{
    const div = document.createElement("div");
    div.className = "entry";
    const t = document.createElement("div");
    t.className = "time";
    t.textContent = e.t;
    const m = document.createElement("div");
    m.className = "msg " + (e.cls||"");
    m.textContent = e.msg;
    div.appendChild(t);
    div.appendChild(m);
    el.appendChild(div);
  });
}

function renderAll(){
  if(!state) return;
  renderPills();
  renderTurn();
  renderHand();
  renderLog();
}

function showSetup(){
  $("setup").classList.remove("hidden");
  $("game").classList.add("hidden");
}

function showGame(){
  $("setup").classList.add("hidden");
  $("game").classList.remove("hidden");
}

function showCard(key){
  const d = CARD[key] || {name:key, desc:""};
  $("cardName").textContent = d.name;
  $("cardDesc").textContent = d.desc;
  $("dlgCard").showModal();
}

function getSelectedCard(){
  const p = currentPlayer();
  const idx = p.hand.findIndex(c=>c.id===state.selectedCardId);
  if(idx<0) return null;
  return { card: p.hand[idx], idx };
}

function removeCardFromHand(player, idx){
  player.hand.splice(idx,1);
  state.selectedCardId = null;
}

async function promptChoice(title, bodyHtml){
  return new Promise((resolve)=>{
    $("promptTitle").textContent = title;
    const body = $("promptBody");
    body.innerHTML = bodyHtml;
    let ok = false;
    $("promptCancel").onclick = ()=>{ ok=false; $("dlgPrompt").close(); resolve(null); };
    $("promptOk").onclick = ()=>{ ok=true; $("dlgPrompt").close(); resolve(true); };
    $("dlgPrompt").showModal();
  });
}

async function promptSelectPlayer(title, includeSelf=false){
  const alive = alivePlayers();
  const list = alive.filter(p=>includeSelf || p!==currentPlayer());
  const opts = list.map((p,i)=>`<label class="opt"><input type="radio" name="pl" value="${p.name}" ${i===0?"checked":""}/> ${p.name}</label>`).join("");
  const html = `
    <div class="promptList">${opts}</div>
    <style>
      .promptList{display:flex; flex-direction:column; gap:8px; margin:10px 0}
      .opt{display:flex; gap:10px; align-items:center; padding:10px; border:1px solid rgba(255,255,255,.12); border-radius:14px}
      .opt input{transform:scale(1.15)}
    </style>
  `;
  const ok = await promptChoice(title, html);
  if(!ok) return null;
  const chosen = document.querySelector('input[name="pl"]:checked')?.value;
  return state.players.find(p=>p.name===chosen) || null;
}

async function promptInsertBoom(){
  const html = `
    <p>Đặt Boom lại vào vị trí nào?</p>
    <div class="promptList">
      <label class="opt"><input type="radio" name="pos" value="top" checked/> Trên cùng</label>
      <label class="opt"><input type="radio" name="pos" value="middle"/> Giữa (ngẫu nhiên)</label>
      <label class="opt"><input type="radio" name="pos" value="bottom"/> Dưới cùng</label>
    </div>
    <style>
      .promptList{display:flex; flex-direction:column; gap:8px; margin:10px 0}
      .opt{display:flex; gap:10px; align-items:center; padding:10px; border:1px solid rgba(255,255,255,.12); border-radius:14px}
      .opt input{transform:scale(1.15)}
    </style>
  `;
  const ok = await promptChoice("Gỡ Boom 🧯", html);
  if(!ok) return null;
  const pos = document.querySelector('input[name="pos"]:checked')?.value || "top";
  return pos;
}

function winCheck(){
  const alive = alivePlayers();
  if(alive.length<=1){
    if(alive.length===1) log(`🎉 ${alive[0].name} thắng!`, "ok");
    else log(`Không còn ai sống... ván kết thúc.`, "bad");
    $("btnDraw").disabled = true;
    $("btnEndTurn").disabled = true;
    return true;
  }
  return false;
}

function advanceTurn(skip=1){
  // move to next alive player respecting direction
  const step = state.direction * skip;
  state.turnIndex = nextAliveIndex(state.turnIndex, step);
  // reset extras for new player
  const p = currentPlayer();
  p.extraDrawThisTurn = 0;
  renderAll();
  save();
}

async function handleDraw(){
  const p = currentPlayer();
  if(!p.alive) return;
  if(state.deck.length===0){ log("Hết bài!"); return; }

  const drawCard = state.deck.pop();
  p.hand.push(drawCard);

  const def = CARD[drawCard.key] || {name: drawCard.key};
  log(`${p.name} rút: ${def.name}`);

  // If BOOM
  if(drawCard.key==="BOOM"){
    const defuseIdx = p.hand.findIndex(c=>c.key==="DEFUSE");
    if(defuseIdx>=0){
      // use defuse automatically
      p.hand.splice(defuseIdx,1); // consume
      p.hand.splice(p.hand.findIndex(c=>c.id===drawCard.id),1); // remove boom from hand
      log(`${p.name} dùng Gỡ Boom 🧯 để sống sót!`, "ok");

      const pos = await promptInsertBoom();
      // insert BOOM back
      const boom = { key:"BOOM", id: crypto.randomUUID() };
      if(pos==="top"){
        state.deck.push(boom);
      }else if(pos==="bottom"){
        state.deck.unshift(boom);
      }else{
        const mid = Math.floor(Math.random()*(state.deck.length+1));
        state.deck.splice(mid,0,boom);
      }
      log(`${p.name} đặt Boom lại vào chồng bài (${pos==="top"?"trên":"":pos==="bottom"?"dưới":"giữa"}).`);
    }else{
      // player eliminated
      p.alive = false;
      // remove boom from hand
      p.hand = p.hand.filter(c=>c.id!==drawCard.id);
      log(`💥 ${p.name} bị Boom! → Bị loại khỏi ván.`, "bad");
      if(winCheck()){ renderAll(); return; }
      // if eliminated on turn, advance immediately
      advanceTurn(1);
      return;
    }
  }

  p.mustDraw = Math.max(0, p.mustDraw - 1);
  if(p.mustDraw===0){
    log(`${p.name} đã rút đủ. Có thể kết thúc lượt.`);
  }

  renderAll();
}

async function playCard(){
  const p = currentPlayer();
  const sel = getSelectedCard();
  if(!sel){ log("Chưa chọn lá nào."); return; }
  const { card, idx } = sel;
  const key = card.key;

  // Defensive: can't "play" BOOM or DEFUSE normally
  if(key==="BOOM"){ log("Không thể đánh Boom."); return; }
  if(key==="DEFUSE"){ log("Gỡ Boom chỉ dùng khi rút trúng Boom."); return; }

  // Remove card by default
  removeCardFromHand(p, idx);

  const name = (CARD[key]?.name) || key;
  log(`${p.name} đánh: ${name}`);

  const modeKey = state.modeKey;

  // BIEN: choose target action
  if(key==="BIEN"){
    const actions = Object.keys(CARD).filter(k=>{
      if(["BOOM","DEFUSE","RAC"].includes(k)) return false;
      // allow actions from both modes
      return true;
    });
    const options = actions.map((k,i)=>`<label class="opt"><input type="radio" name="act" value="${k}" ${i===0?"checked":""}/> ${CARD[k].name}</label>`).join("");
    const ok = await promptChoice("Biến Hình 🎭", `
      <p>Chọn biến thành lá nào?</p>
      <div class="promptList">${options}</div>
      <style>
        .promptList{display:flex; flex-direction:column; gap:8px; margin:10px 0; max-height:50vh; overflow:auto}
        .opt{display:flex; gap:10px; align-items:center; padding:10px; border:1px solid rgba(255,255,255,.12); border-radius:14px}
        .opt input{transform:scale(1.15)}
      </style>
    `);
    if(!ok){ log("Huỷ biến hình."); renderAll(); return; }
    const chosen = document.querySelector('input[name="act"]:checked')?.value;
    if(chosen){
      log(`${p.name} biến hình thành: ${CARD[chosen].name}`);
      await resolveAction(chosen, p);
    }
    renderAll(); save(); return;
  }

  await resolveAction(key, p);
  renderAll();
  save();
}

async function resolveAction(key, p){
  switch(key){
    // Peek
    case "SOI":
    case "RADAR":{
      const n = (key==="RADAR") ? 5 : 3;
      const top = state.deck.slice(-n).reverse().map(c=>CARD[c.key]?.name || c.key);
      await promptChoice(`Xem ${n} lá`, `<p>${top.length? top.map((x,i)=>`${i+1}. ${x}`).join("<br/>") : "Không đủ bài."}</p>`);
      break;
    }

    // Shuffle deck
    case "XAO":{
      shuffle(state.deck);
      log("Chồng bài đã được xáo trộn.");
      break;
    }

    // Skip turn
    case "NE":{
      p.mustDraw = 0;
      log(`${p.name} né lượt: không cần rút.`);
      break;
    }

    // Reverse direction
    case "DAO":{
      state.direction *= -1;
      log(`Đổi chiều chơi: ${state.direction===1?"thuận":"ngược"}.`);
      break;
    }

    // Steal random
    case "CUOPN":{
      const target = await promptSelectPlayer("Chọn người để cướp (ngẫu nhiên)");
      if(!target){ log("Huỷ cướp."); break; }
      if(target.hand.length===0){ log(`${target.name} không có lá nào.`); break; }
      const tIdx = Math.floor(Math.random()*target.hand.length);
      const stolen = target.hand.splice(tIdx,1)[0];
      p.hand.push(stolen);
      log(`${p.name} cướp được 1 lá từ ${target.name}.`);
      break;
    }

    // Attack 2 / 3
    case "TAN2":
    case "TAN3":{
      const n = key==="TAN3" ? 3 : 2;
      const nextIdx = nextAliveIndex(state.turnIndex, state.direction);
      const nxt = state.players[nextIdx];
      nxt.mustDraw += n;
      log(`${nxt.name} bị chỉ định rút thêm ${n} lá (tổng cần rút: ${nxt.mustDraw}).`, "bad");
      break;
    }

    // Space: Speed
    case "TOC":{
      p.extraDrawThisTurn += 1;
      p.mustDraw += 1; // must still draw to finish; treat as "you may do another draw action"
      log(`${p.name} tăng tốc: thêm 1 lượt rút (bạn sẽ phải rút thêm 1 lá).`);
      break;
    }

    // Space: Teleport shuffle top 3
    case "DICH":{
      const n = Math.min(3, state.deck.length);
      const top = [];
      for(let i=0;i<n;i++) top.push(state.deck.pop());
      shuffle(top);
      state.deck.push(...top);
      log("Dịch chuyển: 3 lá trên cùng bị đảo ngẫu nhiên.");
      break;
    }

    // Space: Steal chosen
    case "HUT":{
      const target = await promptSelectPlayer("Chọn người để hút bài (bạn chọn lá)");
      if(!target){ log("Huỷ hút."); break; }
      if(target.hand.length===0){ log(`${target.name} không có lá nào.`); break; }
      // show list of target cards (by name only)
      const opts = target.hand.map((c,i)=>{
        const nm = CARD[c.key]?.name || c.key;
        return `<label class="opt"><input type="radio" name="tc" value="${c.id}" ${i===0?"checked":""}/> ${nm}</label>`;
      }).join("");
      const ok = await promptChoice("Chọn lá để lấy", `
        <div class="promptList">${opts}</div>
        <style>
          .promptList{display:flex; flex-direction:column; gap:8px; margin:10px 0; max-height:50vh; overflow:auto}
          .opt{display:flex; gap:10px; align-items:center; padding:10px; border:1px solid rgba(255,255,255,.12); border-radius:14px}
          .opt input{transform:scale(1.15)}
        </style>
      `);
      if(!ok){ log("Huỷ chọn."); break; }
      const cid = document.querySelector('input[name="tc"]:checked')?.value;
      const idx = target.hand.findIndex(c=>c.id===cid);
      if(idx>=0){
        const taken = target.hand.splice(idx,1)[0];
        p.hand.push(taken);
        log(`${p.name} lấy 1 lá từ ${target.name}.`, "ok");
      }
      break;
    }

    // Space: rewind
    case "NGUOC":{
      const prevIdx = nextAliveIndex(state.turnIndex, -state.direction);
      state.turnIndex = prevIdx;
      log(`Đảo ngược thời gian: quay lại lượt của ${state.players[prevIdx].name}.`);
      break;
    }

    // Combo: requires 2 COMBO in hand to play as pair
    case "COMBO":{
      const count = p.hand.filter(c=>c.key==="COMBO").length;
      if(count < 1){
        log("Lỗi: không còn COMBO trong tay.");
        break;
      }
      // Need a second COMBO to complete pair (since one already removed)
      const secondIdx = p.hand.findIndex(c=>c.key==="COMBO");
      if(secondIdx<0){
        log("Cần 2 lá 'Bộ Đôi' để kích hoạt. Bạn vừa đánh 1 lá nên không đủ.", "bad");
        // return the used card back as compensation
        p.hand.push({ key:"COMBO", id: crypto.randomUUID() });
        break;
      }
      // consume second
      p.hand.splice(secondIdx,1);

      const target = await promptSelectPlayer("Chọn người để lấy 1 lá (ngẫu nhiên)");
      if(!target){ log("Huỷ combo."); break; }
      if(target.hand.length===0){ log(`${target.name} không có lá nào.`); break; }
      const tIdx = Math.floor(Math.random()*target.hand.length);
      const stolen = target.hand.splice(tIdx,1)[0];
      p.hand.push(stolen);
      log(`${p.name} dùng Bộ Đôi lấy được 1 lá từ ${target.name}.`, "ok");
      break;
    }

    // Rac/no effect
    case "RAC":{
      log("Lá rác: không có tác dụng.");
      break;
    }

    default:
      log("Lá này chưa được hỗ trợ hành động (hoặc là lá rác).");
  }
}

function discardSelected(){
  const p = currentPlayer();
  const sel = getSelectedCard();
  if(!sel){ log("Chưa chọn lá nào."); return; }
  const { card, idx } = sel;
  removeCardFromHand(p, idx);
  log(`${p.name} bỏ: ${(CARD[card.key]?.name)||card.key}`);
  renderAll();
  save();
}

function endTurn(){
  const p = currentPlayer();
  if(!p.alive){ advanceTurn(1); return; }

  if(p.mustDraw>0){
    log(`${p.name} chưa rút đủ (${p.mustDraw} lá).`);
    return;
  }

  // reset mustDraw for next time to 1
  p.mustDraw = 1;
  p.extraDrawThisTurn = 0;

  // next player
  advanceTurn(1);
}

function peekTop(){
  const n = MODE[state.modeKey].peekCount;
  const top = state.deck.slice(-n).reverse().map(c=>CARD[c.key]?.name || c.key);
  const title = `Xem ${n} lá (${MODE[state.modeKey].label})`;
  promptChoice(title, `<p>${top.length? top.map((x,i)=>`${i+1}. ${x}`).join("<br/>") : "Không đủ bài."}</p>`);
}

// UI wiring
function bindUI(){
  $("btnStart").onclick = ()=>{
    const pc = Math.max(4, Math.min(10, parseInt($("playerCount").value||"10",10)));
    const modeKey = $("mode").value;
    newGame(pc, modeKey);
  };
  $("btnHow").onclick = ()=> $("dlgHow").showModal();
  $("btnResetAll").onclick = ()=>{
    if(confirm("Xoá dữ liệu lưu và reset game?")){ clearSave(); location.reload(); }
  };

  $("btnBack").onclick = ()=>{ showSetup(); };
  $("btnNew").onclick = ()=>{
    if(confirm("Chơi ván mới? Dữ liệu ván hiện tại sẽ bị thay.")){
      const pc = state.players.length;
      const mk = state.modeKey;
      newGame(pc, mk);
    }
  };

  $("btnDraw").onclick = handleDraw;
  $("btnEndTurn").onclick = endTurn;
  $("btnPlaySelected").onclick = playCard;
  $("btnDiscardSelected").onclick = discardSelected;
  $("btnPeek").onclick = peekTop;
  $("btnSave").onclick = ()=>{ save(); log("Đã lưu."); };

  $("btnCloseCard").onclick = ()=> $("dlgCard").close();

  // PWA install prompt
  window.addEventListener("beforeinstallprompt", (e)=>{
    e.preventDefault();
    deferredPrompt = e;
    $("btnInstall").classList.remove("hidden");
  });
  $("btnInstall").onclick = async ()=>{
    if(!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    $("btnInstall").classList.add("hidden");
  };
}

function boot(){
  bindUI();

  // service worker
  if("serviceWorker" in navigator){
    navigator.serviceWorker.register("sw.js").catch(()=>{});
  }

  const saved = load();
  if(saved && saved.players && saved.deck){
    state = saved;
    renderAll();
    showGame();
    log("Tiếp tục ván đang chơi (đã load từ lưu).");
  }else{
    showSetup();
  }
}

boot();
