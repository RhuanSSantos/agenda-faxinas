"use strict";

/* =========================================================
   Agenda de Faxinas — app local (dados no próprio aparelho)
   ========================================================= */

const KEY_APPT = "af_appointments";
const KEY_CLI  = "af_clients";

const MESES = ["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];

let appointments = load(KEY_APPT);
let clients      = load(KEY_CLI);

const KEY_FX = "af_fx";
let fxRate = (function(){ try{ return JSON.parse(localStorage.getItem(KEY_FX)); }catch(e){ return null; } })();
async function fetchFx(){
  try{
    const r = await fetch("https://economia.awesomeapi.com.br/last/USD-BRL", {cache:"no-store"});
    const j = await r.json();
    const bid = parseFloat(j.USDBRL.bid);
    if(bid>0){ fxRate={rate:bid, date:toKey(new Date())}; localStorage.setItem(KEY_FX, JSON.stringify(fxRate)); renderSummary(); }
  }catch(e){ /* sem internet: usa a ultima cotacao salva */ }
}

let viewDate   = new Date();           // mês exibido
let selectedKey = toKey(new Date());   // dia selecionado (YYYY-MM-DD)

/* ---------------- Persistência ---------------- */
function load(k){ try{ return JSON.parse(localStorage.getItem(k)) || []; }catch(e){ return []; } }
function save(){ localStorage.setItem(KEY_APPT, JSON.stringify(appointments)); localStorage.setItem(KEY_CLI, JSON.stringify(clients)); }
function uid(){ return (Date.now().toString(36) + Math.random().toString(36).slice(2,7)); }

/* ---------------- Datas ---------------- */
function toKey(d){ return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }
function keyToDate(k){ const [y,m,dd]=k.split("-").map(Number); return new Date(y,m-1,dd); }
function money(v){ const n=Number(v)||0; return n.toLocaleString("en-US",{style:"currency",currency:"USD"}); }
function moneyBRL(v){ const n=Number(v)||0; return n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"}); }
function el(id){ return document.getElementById(id); }

/* ---------------- Toast ---------------- */
let toastT;
function toast(msg){ const t=el("toast"); t.textContent=msg; t.classList.add("show"); clearTimeout(toastT); toastT=setTimeout(()=>t.classList.remove("show"),2000); }

/* =========================================================
   CALENDÁRIO
   ========================================================= */
function renderCalendar(){
  const y=viewDate.getFullYear(), m=viewDate.getMonth();
  el("monthLabel").textContent = MESES[m] + " " + y;

  const first = new Date(y,m,1).getDay();
  const days  = new Date(y,m+1,0).getDate();
  const todayKey = toKey(new Date());

  const cal = el("calendar"); cal.innerHTML="";
  for(let i=0;i<first;i++){ const c=document.createElement("div"); c.className="cell empty"; cal.appendChild(c); }

  for(let d=1; d<=days; d++){
    const key = y+"-"+String(m+1).padStart(2,"0")+"-"+String(d).padStart(2,"0");
    const c=document.createElement("div");
    c.className="cell";
    if(key===todayKey) c.classList.add("today");
    if(key===selectedKey) c.classList.add("selected");
    c.innerHTML = "<span>"+d+"</span>";
    const n = appointments.filter(a=>a.date===key).length;
    if(n>0){ const dot=document.createElement("div"); dot.className="dot"; c.appendChild(dot);
             if(n>1){ const cnt=document.createElement("div"); cnt.className="cnt"; cnt.textContent=n; c.appendChild(cnt);} }
    c.onclick=()=>{ selectedKey=key; renderCalendar(); renderDay(); };
    cal.appendChild(c);
  }
  renderSummary();
}

function renderSummary(){
  const y=viewDate.getFullYear(), m=viewDate.getMonth();
  const prefix = y+"-"+String(m+1).padStart(2,"0");
  const doMes = appointments.filter(a=>a.date.startsWith(prefix));
  const agendado = doMes.reduce((s,a)=>s+(Number(a.value)||0),0);
  const recebido = doMes.filter(a=>a.status==="Pago").reduce((s,a)=>s+(Number(a.value)||0),0);
  let fx;
  if(fxRate && fxRate.rate){
    const d = fxRate.date ? (fxRate.date.slice(8,10)+"/"+fxRate.date.slice(5,7)) : "";
    fx = '<div class="fx-line">Cotação'+(d?(" de "+d):"")+': <b>'+moneyBRL(fxRate.rate)+'</b>/US$ · Recebido ≈ <b>'+moneyBRL(recebido*fxRate.rate)+'</b> · Previsto ≈ '+moneyBRL(agendado*fxRate.rate)+'</div>';
  } else {
    fx = '<div class="fx-muted">Conecte à internet uma vez para ver o total em reais.</div>';
  }
  el("summary").innerHTML =
    '<div class="boxes">'+
      '<div class="box"><small>No mês</small><b>'+doMes.length+' faxinas</b></div>'+
      '<div class="box"><small>Previsto</small><b>'+money(agendado)+'</b></div>'+
      '<div class="box"><small>Recebido</small><b>'+money(recebido)+'</b></div>'+
    '</div>'+ fx;
}

function renderDay(){
  const d = keyToDate(selectedKey);
  const diaSemana = ["domingo","segunda","terça","quarta","quinta","sexta","sábado"][d.getDay()];
  el("dayTitle").textContent = diaSemana+", "+d.getDate()+" de "+MESES[d.getMonth()];

  const list = appointments.filter(a=>a.date===selectedKey).sort((a,b)=>(a.time||"").localeCompare(b.time||""));
  const box = el("dayList");
  el("btnClearDay").classList.toggle("hidden", list.length===0);
  el("btnClearDay").onclick=()=>clearDay(selectedKey);
  if(list.length===0){ box.innerHTML='<div class="empty-msg">Nenhuma faxina neste dia.<br>Toque no botão + para agendar.</div>'; return; }

  box.innerHTML="";
  list.forEach(a=>{
    const card=document.createElement("div");
    card.className="appt "+a.status;
    card.innerHTML =
      '<div class="row1"><span class="hora">'+(a.time||"--:--")+'</span><span class="valor">'+money(a.value)+'</span></div>'+
      '<div class="nome">'+esc(a.client||"(sem nome)")+'</div>'+
      (a.address?'<a class="end" href="https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(a.address)+'" target="_blank" rel="noopener">📍 '+esc(a.address)+'</a>':'')+
      (a.notes?'<div class="obs">'+esc(a.notes)+'</div>':'')+
      '<div class="chips">'+
        '<span class="chip status '+a.status+'" data-act="status">'+a.status+'</span>'+
        '<span class="chip" data-act="repeat">🔁 Repetir</span>'+
        '<span class="chip wa" data-act="wa1">📲 Confirmar</span>'+
        '<span class="chip wa" data-act="wa2">📲 Agradecer</span>'+
        '<span class="chip wa" data-act="wa3">📲 Lembrete</span>'+
        '<span class="chip" data-act="cal">🔔 Calendário</span>'+
        '<span class="chip" data-act="edit">✏️ Editar</span>'+
        '<span class="chip chip-del" data-act="del">🗑 Excluir</span>'+
      '</div>';
    card.querySelector('[data-act="status"]').onclick=()=>cycleStatus(a.id);
    card.querySelector('[data-act="repeat"]').onclick=()=>repeatAppt(a.id);
    card.querySelector('[data-act="wa1"]').onclick=()=>openWhats(a, msgConfirm(a));
    card.querySelector('[data-act="wa2"]').onclick=()=>openWhats(a, MSG_THANKS);
    card.querySelector('[data-act="wa3"]').onclick=()=>openWhats(a, MSG_REMINDER);
    card.querySelector('[data-act="cal"]').onclick=()=>exportICS(a);
    card.querySelector('[data-act="edit"]').onclick=()=>openAppt(a.id);
    card.querySelector('[data-act="del"]').onclick=()=>quickDelete(a.id);
    box.appendChild(card);
  });
}

function esc(s){ const d=document.createElement("div"); d.textContent=s; return d.innerHTML; }

function cycleStatus(id){
  const a=appointments.find(x=>x.id===id); if(!a) return;
  a.status = a.status==="Agendado" ? "Concluído" : a.status==="Concluído" ? "Pago" : "Agendado";
  save(); renderDay(); renderCalendar();
}

function quickDelete(id){
  const a=appointments.find(x=>x.id===id); if(!a) return;
  if(!confirm("Excluir a faxina de "+(a.client||"")+"?")) return;
  appointments = appointments.filter(x=>x.id!==id);
  save(); renderDay(); renderCalendar(); toast("Faxina excluída.");
}

function clearDay(key){
  const n = appointments.filter(a=>a.date===key).length;
  if(n===0) return;
  if(!confirm("Excluir TODAS as "+n+" faxinas deste dia?\n\nDica: se quiser guardar o histórico, faça um backup (seta para baixo) antes.")) return;
  appointments = appointments.filter(a=>a.date!==key);
  save(); renderDay(); renderCalendar(); toast(n+" faxinas excluídas.");
}

function repeatAppt(id){
  const a=appointments.find(x=>x.id===id); if(!a) return;
  openAppt(null);
  el("modalTitle").textContent="Repetir faxina";
  el("fCliente").value=a.client||"";
  el("fEndereco").value=a.address||"";
  el("fValor").value=a.value!=null?a.value:"";
  el("fObs").value=a.notes||"";
  el("fHora").value=a.time||"08:00";
  el("fData").value=selectedKey;
  toast("Escolha a nova data e horário.");
}

function openApptForClient(c){
  openAppt(null);
  el("modalTitle").textContent="Agendar faxina";
  el("fCliente").value=c.name;
  el("fEndereco").value=c.address||"";
  if(c.value!=null && c.value!=="") el("fValor").value=c.value;
}

/* =========================================================
   MODAL AGENDAMENTO
   ========================================================= */
function openAppt(id){
  const isEdit = !!id;
  el("modalTitle").textContent = isEdit ? "Editar faxina" : "Nova faxina";
  el("btnDeleteAppt").classList.toggle("hidden", !isEdit);
  refreshClientDatalist(); refreshClientPicker();

  if(isEdit){
    const a=appointments.find(x=>x.id===id);
    el("apptId").value=a.id; el("fData").value=a.date; el("fHora").value=a.time||"";
    el("fCliente").value=a.client||""; el("fEndereco").value=a.address||"";
    el("fValor").value=a.value!=null?a.value:""; el("fStatus").value=a.status||"Agendado";
    el("fObs").value=a.notes||"";
  }else{
    el("apptId").value=""; el("fData").value=selectedKey; el("fHora").value="08:00";
    el("fCliente").value=""; el("fEndereco").value=""; el("fValor").value=""; el("fStatus").value="Agendado"; el("fObs").value="";
  }
  openModal("modal");
}

el("fCliente").addEventListener("change", ()=>{
  const c = clients.find(x=>x.name.toLowerCase()===el("fCliente").value.trim().toLowerCase());
  if(c){ if(!el("fEndereco").value) el("fEndereco").value=c.address||""; if(!el("fValor").value && c.value!=null) el("fValor").value=c.value; }
});
el("fClientePick").addEventListener("change", ()=>{
  const c = clients.find(x=>x.id===el("fClientePick").value);
  if(c){ el("fCliente").value=c.name; el("fEndereco").value=c.address||""; if(c.value!=null && c.value!=="") el("fValor").value=c.value; }
});

el("btnSaveAppt").onclick=()=>{
  const cliente = el("fCliente").value.trim();
  const data = el("fData").value;
  if(!cliente){ toast("Coloque o nome do cliente."); return; }
  if(!data){ toast("Escolha a data."); return; }
  const id = el("apptId").value;
  const obj = {
    date:data, time:el("fHora").value, client:cliente,
    address:el("fEndereco").value.trim(), value:parseFloat(el("fValor").value)||0,
    status:el("fStatus").value, notes:el("fObs").value.trim()
  };
  if(id){ Object.assign(appointments.find(x=>x.id===id), obj); }
  else{ obj.id=uid(); appointments.push(obj); }

  // cadastra cliente novo automaticamente
  if(!clients.find(c=>c.name.toLowerCase()===cliente.toLowerCase())){
    clients.push({id:uid(), name:cliente, address:obj.address, phone:"", value:obj.value, notes:""});
  }
  save(); selectedKey=data; viewDate=keyToDate(data);
  closeModal("modal"); switchTo("agenda"); renderCalendar(); renderDay(); toast("Faxina salva!");
};

el("btnDeleteAppt").onclick=()=>{
  const id=el("apptId").value; if(!id) return;
  if(!confirm("Excluir esta faxina?")) return;
  appointments = appointments.filter(x=>x.id!==id);
  save(); closeModal("modal"); renderCalendar(); renderDay(); toast("Faxina excluída.");
};

/* =========================================================
   CLIENTES
   ========================================================= */
function renderClients(){
  const box=el("clientList");
  if(clients.length===0){ box.innerHTML='<div class="empty-msg">Nenhum cliente cadastrado ainda.<br>Toque no + para adicionar.</div>'; return; }
  box.innerHTML="";
  clients.slice().sort((a,b)=>a.name.localeCompare(b.name)).forEach(c=>{
    const div=document.createElement("div"); div.className="client";
    div.innerHTML='<div class="nome">'+esc(c.name)+'</div>'+
      '<div class="info">'+(c.address?'📍 '+esc(c.address):'')+(c.phone?' · 📞 '+esc(c.phone):'')+(c.value?' · '+money(c.value):'')+'</div>';
    div.onclick=()=>openClient(c.id);
    box.appendChild(div);
  });
}
function refreshClientDatalist(){
  el("clientNames").innerHTML = clients.map(c=>'<option value="'+esc(c.name)+'">').join("");
}
function refreshClientPicker(){
  const sel=el("fClientePick");
  sel.innerHTML = '<option value="">— escolher cliente salvo —</option>' +
    clients.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(c=>'<option value="'+c.id+'">'+esc(c.name)+'</option>').join("");
  sel.value="";
}
function openClient(id){
  const isEdit=!!id;
  el("modalClientTitle").textContent=isEdit?"Editar cliente":"Novo cliente";
  el("btnDeleteClient").classList.toggle("hidden", !isEdit);
  el("btnAgendarCliente").classList.toggle("hidden", !isEdit);
  if(isEdit){ const c=clients.find(x=>x.id===id);
    el("clientId").value=c.id; el("cNome").value=c.name; el("cEndereco").value=c.address||"";
    el("cTelefone").value=c.phone||""; el("cValor").value=c.value!=null?c.value:""; el("cObs").value=c.notes||"";
  }else{ el("clientId").value=""; el("cNome").value=""; el("cEndereco").value=""; el("cTelefone").value=""; el("cValor").value=""; el("cObs").value=""; }
  openModal("modalClient");
}
el("btnSaveClient").onclick=()=>{
  const nome=el("cNome").value.trim(); if(!nome){ toast("Coloque o nome."); return; }
  const id=el("clientId").value;
  const obj={ name:nome, address:el("cEndereco").value.trim(), phone:el("cTelefone").value.trim(), value:parseFloat(el("cValor").value)||0, notes:el("cObs").value.trim() };
  if(id){ Object.assign(clients.find(x=>x.id===id), obj); } else { obj.id=uid(); clients.push(obj); }
  save(); closeModal("modalClient"); renderClients(); toast("Cliente salvo!");
};
el("btnAgendarCliente").onclick=()=>{
  const id=el("clientId").value; const c=clients.find(x=>x.id===id); if(!c) return;
  closeModal("modalClient"); switchTo("agenda"); openApptForClient(c);
};
el("btnDeleteClient").onclick=()=>{
  const id=el("clientId").value; if(!id) return;
  if(!confirm("Excluir este cliente? (as faxinas já agendadas continuam)")) return;
  clients=clients.filter(x=>x.id!==id); save(); closeModal("modalClient"); renderClients(); toast("Cliente excluído.");
};

/* =========================================================
   BACKUP (exportar) e RESTAURAR (importar)
   ========================================================= */
el("btnBackup").onclick=()=>{
  const data={ app:"Agenda de Faxinas", version:1, exportedAt:new Date().toISOString(), appointments, clients };
  const blob=new Blob([JSON.stringify(data,null,2)], {type:"application/json"});
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");
  a.href=url; a.download="backup-agenda-"+toKey(new Date())+".json";
  document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  toast("Backup gerado. Guarde o arquivo!");
};
el("btnImport").onclick=()=> el("importFile").click();
el("importFile").addEventListener("change", (e)=>{
  const file=e.target.files[0]; if(!file) return;
  const reader=new FileReader();
  reader.onload=()=>{
    try{
      const data=JSON.parse(reader.result);
      if(!data || !Array.isArray(data.appointments) || !Array.isArray(data.clients)) throw new Error("formato");
      if(!confirm("Isto vai SUBSTITUIR os dados atuais pelos do backup. Continuar?")) { el("importFile").value=""; return; }
      appointments=data.appointments; clients=data.clients; save();
      renderCalendar(); renderDay(); renderClients(); toast("Backup restaurado!");
    }catch(err){ toast("Arquivo inválido."); }
    el("importFile").value="";
  };
  reader.readAsText(file);
});

/* =========================================================
   EXPORTAR PARA O CALENDÁRIO (.ics) — dá o alarme no iPhone
   ========================================================= */
function waDigits(phone){
  let d=(phone||"").replace(/\D/g,"");
  if(!d) return null;
  if(d.length===10) d="1"+d;   // EUA sem o codigo do pais (1)
  return d;
}

function openWhats(appt, message){
  const c = clients.find(x=>x.name.toLowerCase()===(appt.client||"").toLowerCase());
  const digits = waDigits(c && c.phone);
  if(!digits){ toast("Cadastre o telefone do cliente na aba Clientes (com código do país)."); return; }
  const url = "https://wa.me/"+digits+"?text="+encodeURIComponent(message);
  const a=document.createElement("a"); a.href=url; a.target="_blank"; a.rel="noopener";
  document.body.appendChild(a); a.click(); a.remove();
}

function msgConfirm(appt){
  const wd = keyToDate(appt.date).toLocaleDateString("en-US",{weekday:"long"});
  return "Hi! I hope you're doing well. I'm just confirming our cleaning scheduled for "+wd+". Is everything okay for that day? Thank you!";
}

const MSG_THANKS = "Hi! I hope you're doing well. Thank you so much for your payment!";

const MSG_REMINDER = "Hi! I hope you're doing well. I just wanted to check if you were happy with the cleaning and if everything turned out well. If there's anything you didn't like or you'd like me to fix, please feel free to let me know. Thank you so much!";

function exportICS(a){
  const [y,m,d]=a.date.split("-");
  const [hh,mm]=(a.time||"08:00").split(":");
  const start=new Date(y,m-1,d,hh,mm,0);
  const end=new Date(start.getTime()+3*60*60*1000);
  const fmt=(dt)=>dt.getFullYear()+String(dt.getMonth()+1).padStart(2,"0")+String(dt.getDate()).padStart(2,"0")+"T"+String(dt.getHours()).padStart(2,"0")+String(dt.getMinutes()).padStart(2,"0")+"00";
  const ics=[
    "BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Agenda de Faxinas//PT-BR//EN",
    "BEGIN:VEVENT","UID:"+(a.id||uid())+"@agenda",
    "DTSTART:"+fmt(start),"DTEND:"+fmt(end),
    "SUMMARY:Faxina - "+(a.client||""),
    "LOCATION:"+(a.address||""),
    "DESCRIPTION:"+(a.notes||""),
    "BEGIN:VALARM","ACTION:DISPLAY","DESCRIPTION:Faxina","TRIGGER:-PT1H","END:VALARM",
    "END:VEVENT","END:VCALENDAR"
  ].join("\r\n");
  const blob=new Blob([ics],{type:"text/calendar"});
  const url=URL.createObjectURL(blob);
  const link=document.createElement("a");
  link.href=url; link.download="faxina-"+(a.client||"cliente").replace(/[^a-zA-Z0-9]/g,"_")+".ics";
  document.body.appendChild(link); link.click(); link.remove(); setTimeout(()=>URL.revokeObjectURL(url),1000);
  toast("Abra o arquivo para adicionar ao Calendário.");
}

/* =========================================================
   NAVEGAÇÃO / MODAIS
   ========================================================= */
function openModal(id){ el(id).classList.remove("hidden"); }
function closeModal(id){ el(id).classList.add("hidden"); }
document.querySelectorAll("[data-close]").forEach(b=> b.onclick=()=>closeModal(b.dataset.close));
document.querySelectorAll(".modal").forEach(m=> m.addEventListener("click",(e)=>{ if(e.target===m) closeModal(m.id); }));

el("prevMonth").onclick=()=>{ viewDate.setMonth(viewDate.getMonth()-1); renderCalendar(); };
el("nextMonth").onclick=()=>{ viewDate.setMonth(viewDate.getMonth()+1); renderCalendar(); };

let currentView="agenda";
function switchTo(view){
  currentView=view;
  document.querySelectorAll(".nav-btn").forEach(b=>b.classList.toggle("active", b.dataset.view===view));
  el("view-agenda").classList.toggle("active", view==="agenda");
  el("view-clientes").classList.toggle("active", view==="clientes");
  if(view==="clientes") renderClients();
}
document.querySelectorAll(".nav-btn").forEach(btn=> btn.onclick=()=>switchTo(btn.dataset.view));
el("btnNovoCliente").onclick=()=>openClient(null);

el("fab").onclick=()=>{ if(currentView==="agenda") openAppt(null); else openClient(null); };

/* ---------------- Início ---------------- */
renderCalendar();
renderDay();
fetchFx();

/* ---------------- Service Worker (offline) ---------------- */
if("serviceWorker" in navigator){
  window.addEventListener("load", ()=> navigator.serviceWorker.register("service-worker.js").catch(()=>{}));
}
