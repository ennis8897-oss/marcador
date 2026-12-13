const $=id=>document.getElementById(id), API="/api";
let token="", state=null, baseElapsed=0, clockBase=0, timer=null;
const auth=()=>({Authorization:`Bearer ${token}`,"Content-Type":"application/json"});
async function post(path,data={}){const r=await fetch(`${API}/${path}`,{method:"POST",headers:auth(),body:JSON.stringify(data)});const j=await r.json();if(!r.ok)throw Error(j.error||"Error");return j;}
async function getState(){const r=await fetch(`${API}/state?ts=${Date.now()}`,{cache:"no-store"});if(!r.ok)throw Error("No se pudo conectar con el servidor.");return r.json();}
function elapsed(){return state?.running?baseElapsed+Math.floor((Date.now()-clockBase)/1000):Number(state?.elapsed_seconds||0)}
function fmt(n){return `${String(Math.floor(n/60)).padStart(2,"0")}:${String(n%60).padStart(2,"0")}`}
function paint(s){state=s;baseElapsed=Number(s.elapsed_seconds||0);clockBase=s.started_at?new Date(s.started_at).getTime():Date.now();
$("home_name").value=s.home_name;$("away_name").value=s.away_name;$("home_badge").value=s.home_badge;$("away_badge").value=s.away_badge;$("home_color").value=s.home_color;$("away_color").value=s.away_color;$("period").value=s.period;
$("p-home-name").textContent=s.home_name;$("p-away-name").textContent=s.away_name;$("p-home-badge").textContent=s.home_badge;$("p-away-badge").textContent=s.away_badge;$("p-home-score").textContent=s.home_score;$("p-away-score").textContent=s.away_score;$("p-period").textContent=s.period;$("home-label").textContent=s.home_name;$("away-label").textContent=s.away_name;
$("p-home-badge").style.background=s.home_color;$("p-away-badge").style.background=s.away_color;
$("stats-goals").textContent=`${s.home_score} - ${s.away_score}`;$("stats-yellow").textContent=`${s.home_yellow} - ${s.away_yellow}`;$("stats-red").textContent=`${s.home_red} - ${s.away_red}`;
$("history").innerHTML=(s.events||[]).slice(0,12).map(e=>`<li>${new Date(e.at).toLocaleTimeString("es-AR",{hour:"2-digit",minute:"2-digit"})} · ${esc(e.type)} · ${esc(e.team==="home"?s.home_name:s.away_name)}${e.player?" · "+esc(e.player):""}${e.detail?" · "+esc(e.detail):""}</li>`).join("")||"<li>Sin eventos todavía.</li>";
$("start-clock").disabled=s.running;$("pause-clock").disabled=!s.running;updateClock();}
function updateClock(){const t=fmt(elapsed());$("p-clock").textContent=t;$("clock-big").textContent=t;}
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
async function refresh(){try{const s=await getState();paint(s);}catch(e){$("status").textContent=e.message;}}
$("login-form").addEventListener("submit",async e=>{e.preventDefault();$("login-error").textContent="";try{const r=await fetch(`${API}/login-admin`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password:$("password").value})});const j=await r.json();if(!r.ok)throw Error(j.error);token=j.token;$("login").classList.add("hidden");$("workspace").classList.remove("hidden");$("obs-url").textContent=location.origin+"/marcador";$("mod-url").textContent=location.origin+"/moderadores";await refresh();timer=setInterval(refresh,1800);setInterval(updateClock,250);}catch(err){$("login-error").textContent=err.message;}});
$("logout").onclick=()=>{token="";clearInterval(timer);$("workspace").classList.add("hidden");$("login").classList.remove("hidden");$("password").value="";};
$("save-teams").onclick=async()=>{try{paint(await post("update",{home_name:$("home_name").value,away_name:$("away_name").value,home_badge:$("home_badge").value,away_badge:$("away_badge").value,home_color:$("home_color").value,away_color:$("away_color").value}));$("status").textContent="Equipos actualizados.";}catch(e){$("status").textContent=e.message;}};
$("period").onchange=async()=>{try{paint(await post("update",{period:$("period").value}));}catch(e){$("status").textContent=e.message;}};
$("start-clock").onclick=async()=>{try{paint(await post("update",{elapsed_seconds:elapsed(),running:true,started_at:new Date().toISOString()}));}catch(e){$("status").textContent=e.message;}};
$("pause-clock").onclick=async()=>{try{paint(await post("update",{elapsed_seconds:elapsed(),running:false}));}catch(e){$("status").textContent=e.message;}};
$("reset-clock").onclick=async()=>{try{paint(await post("update",{elapsed_seconds:0,running:false,period:"PREVIA"}));}catch(e){$("status").textContent=e.message;}};
document.querySelectorAll("[data-event]").forEach(b=>b.onclick=async()=>{const player=prompt("Jugador (opcional):")||"";const detail=b.dataset.event==="CAMBIO"?(prompt("Detalle del cambio (opcional):")||""):"";try{paint(await post("event",{type:b.dataset.event,team:b.dataset.team,player,detail}));$("status").textContent="Evento registrado y sincronizado.";}catch(e){$("status").textContent=e.message;}});
$("undo").onclick=async()=>{try{paint(await post("undo-event"));$("status").textContent="Último evento deshecho.";}catch(e){$("status").textContent=e.message;}};
$("save-code").onclick=async()=>{try{await post("moderator-code",{code:$("mod-code").value});$("mod-message").textContent="Código guardado. Compartilo de forma privada con tus moderadores.";$("mod-code").value="";}catch(e){$("mod-message").textContent=e.message;}};
$("copy-url").onclick=async()=>{await navigator.clipboard.writeText(location.origin+"/marcador");$("copy-url").textContent="¡Copiada!";setTimeout(()=>$("copy-url").textContent="Copiar URL",1800);};
