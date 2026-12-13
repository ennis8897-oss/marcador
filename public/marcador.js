const $=id=>document.getElementById(id);
let state=null, firstLoad=true, lastEventId=null, alertTimer=null;
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function fmt(n){return `${String(Math.floor(n/60)).padStart(2,"0")}:${String(n%60).padStart(2,"0")}`}
function clock(){if(!state)return"00:00";let n=Number(state.elapsed_seconds||0);if(state.running&&state.started_at)n+=Math.max(0,Math.floor((Date.now()-new Date(state.started_at).getTime())/1000));return fmt(n)}
function showEvent(e,s){
  const box=$("event-alert"), icon=$("event-icon"), title=$("event-title"), player=$("event-player"), kicker=$("event-kicker");
  const team=e.team==="home"?s.home_name:s.away_name;
  const who=String(e.player||"").trim(), detail=String(e.detail||"").trim();
  let symbol="⚽", heading="¡GOOOL!", sub=who?`${who} · ${team}`:team, label="GOL";
  if(e.type==="AMARILLA"){symbol="🟨";heading="TARJETA AMARILLA";sub=who?`${who} · ${team}`:team;label="TARJETA";}
  if(e.type==="ROJA"){symbol="🟥";heading="TARJETA ROJA";sub=who?`${who} · ${team}`:team;label="TARJETA";}
  if(e.type==="CAMBIO"){symbol="🔄";heading="CAMBIO";sub=`ENTRA: ${who||"—"}${detail?"  ·  SALE: "+detail:""}`;label=team;}
  icon.textContent=symbol;title.textContent=heading;player.textContent=sub;kicker.textContent=label;
  box.classList.remove("show");void box.offsetWidth;box.classList.add("show");
  clearTimeout(alertTimer);alertTimer=setTimeout(()=>box.classList.remove("show"),4900);
}
function render(s){
  const previous=lastEventId;
  state=s;
  $("o-home-name").textContent=s.home_name;$("o-away-name").textContent=s.away_name;
  $("o-home-badge").textContent=s.home_badge;$("o-away-badge").textContent=s.away_badge;
  $("o-home-score").textContent=s.home_score;$("o-away-score").textContent=s.away_score;
  $("o-period").textContent=s.period;$("o-clock").textContent=clock();
  $("o-home-cards").textContent="🟨 "+s.home_yellow+"  🟥 "+s.home_red;
  $("o-away-cards").textContent="🟨 "+s.away_yellow+"  🟥 "+s.away_red;
  const latest=(s.events||[])[0]||null;
  if(firstLoad){lastEventId=latest?.id||null;firstLoad=false;}
  else if(latest&&latest.id&&latest.id!==previous){showEvent(latest,s);lastEventId=latest.id;}
  else if(!latest){lastEventId=null;}
}
async function refresh(){try{const r=await fetch("/.netlify/functions/api?action=state&ts="+Date.now(),{cache:"no-store"});if(r.ok)render(await r.json());}catch{}}
refresh();setInterval(refresh,900);setInterval(()=>{if(state)$("o-clock").textContent=clock()},250);
