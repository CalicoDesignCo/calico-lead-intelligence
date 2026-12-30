(function(){'use strict';
var C=window.CLI_TRACKER||{},F='cli_first_touch',L='cli_last_touch',S='cli_session',field=C.payloadField||'cli_attribution_payload',ret=(parseInt(C.retentionDays||90,10))*86400000,timeout=(parseInt(C.sessionMinutes||30,10))*60000,maxUrl=parseInt(C.maxUrlLength||2048,10),maxValue=parseInt(C.maxValueLength||255,10);
var fallbackKeys=['utm_source','utm_medium','utm_campaign','campaign','campaign_name','utm_term','utm_content','utm_id','campaign_id','campaignid','gad_campaignid','gclid','gbraid','wbraid','fbclid','msclkid','ttclid','li_fat_id','epik','mc_cid','mc_eid'];
var allowed=(Array.isArray(C.allowedQueryKeys)&&C.allowedQueryKeys.length?C.allowedQueryKeys:fallbackKeys).map(function(k){return String(k).toLowerCase()});
function get(k,d){try{return JSON.parse(localStorage.getItem(k))||d}catch(e){return d}}
function set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
function safeValue(v){v=String(v==null?'':v).trim();if(!v)return'';var decoded=v.replace(/\+/g,' ');for(var i=0;i<2;i++){try{var next=decodeURIComponent(decoded);if(next===decoded)break;decoded=next}catch(e){break}}if(/[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}/i.test(decoded))return'';if(/(?:https?:\/\/|www\.)/i.test(decoded))return'';return v.substring(0,maxValue)}
function safeUrl(raw){try{var u=new URL(String(raw||''),location.href);if(u.protocol!=='http:'&&u.protocol!=='https:')return'';var kept=[];allowed.forEach(function(k){var v=safeValue(u.searchParams.get(k));if(v)kept.push([k,v])});u.username='';u.password='';u.hash='';u.search='';kept.forEach(function(pair){u.searchParams.append(pair[0],pair[1])});return u.toString().substring(0,maxUrl)}catch(e){return''}}
function params(){var o={},u;try{u=new URL(location.href)}catch(e){return o}allowed.forEach(function(k){var v=safeValue(u.searchParams.get(k));if(v)o[k]=v});return o}
function hostname(u){try{return new URL(u,location.href).hostname.toLowerCase().replace(/^www\./,'')}catch(e){return''}}
function externalReferrer(){var r=document.referrer||'';return r&&hostname(r)!==hostname(location.href)?safeUrl(r):''}
function safeLabel(v){return String(v||'').replace(/[<>]/g,'').substring(0,32)}
function scrubTouch(t){if(!t||typeof t!=='object'||Array.isArray(t))return null;var out={};allowed.forEach(function(k){var v=safeValue(t[k]);if(v)out[k]=v});out.landing_url=safeUrl(t.landing_url);out.external_referrer=safeUrl(t.external_referrer);out.timestamp=Math.max(0,parseInt(t.timestamp||0,10)||0);return out}
function scrubSession(s){if(!s||typeof s!=='object'||Array.isArray(s))return null;var urls=Array.isArray(s.visited_urls)?s.visited_urls.slice(-50).map(safeUrl).filter(Boolean):[];return{chat_after:chatPosition(s,urls.length),session_started:Math.max(0,parseInt(s.session_started||0,10)||0),last_activity:Math.max(0,parseInt(s.last_activity||0,10)||0),pages_viewed:Math.min(50,Math.max(0,parseInt(s.pages_viewed||urls.length,10)||0)),unique_pages_viewed:Math.min(50,Math.max(0,parseInt(s.unique_pages_viewed||0,10)||0)),visited_urls:urls,previous_url:safeUrl(s.previous_url),current_url:safeUrl(s.current_url),device:safeLabel(s.device),browser:safeLabel(s.browser)}}
function device(){var u=navigator.userAgent||'';if(/tablet|ipad/i.test(u))return'Tablet';if(/mobile|iphone|android/i.test(u))return'Mobile';return'Desktop'}
function browser(){var u=navigator.userAgent||'';if(/Edg\//.test(u))return'Edge';if(/OPR\//.test(u))return'Opera';if(/Chrome\//.test(u))return'Chrome';if(/Safari\//.test(u)&&!/Chrome\//.test(u))return'Safari';if(/Firefox\//.test(u))return'Firefox';return'Other'}
var now=Date.now(),q=params(),ref=externalReferrer(),currentUrl=safeUrl(location.href),storedSession=scrubSession(get(S,null)),newSession=!storedSession||now-(storedSession.last_activity||0)>timeout,first=scrubTouch(get(F,null));if(first&&now-(first.timestamp||0)>ret)first=null;if(!first)first=Object.assign({},q,{landing_url:currentUrl,external_referrer:ref,timestamp:now});set(F,first);
var meaningful=Object.keys(q).length>0||!!ref,last=scrubTouch(get(L,null)),touch=Object.assign({},q,{landing_url:currentUrl,external_referrer:ref,timestamp:now});if(newSession||!last||meaningful)last=touch;set(L,last);
// A position in the current page trail only. Never copy conversation data into tracking.
function chatPosition(s,count){
    var n=s.chat_after;
    return Number.isInteger(n)&&n>=0&&n<=count?n:null;
}
var ses=newSession?{session_started:Math.floor(now/1000),pages_viewed:0,unique_pages_viewed:0,visited_urls:[],previous_url:'',current_url:'',device:'',browser:'',last_activity:0}:storedSession;var urls=Array.isArray(ses.visited_urls)?ses.visited_urls:[];ses.previous_url=urls.length?urls[urls.length-1]:'';if(currentUrl&&(!urls.length||urls[urls.length-1]!==currentUrl))urls.push(currentUrl);if(urls.length>50&&ses.chat_after!=null)ses.chat_after=Math.max(0,ses.chat_after-1);ses.visited_urls=urls.slice(-50);ses.pages_viewed=ses.visited_urls.length;ses.unique_pages_viewed=(new Set(ses.visited_urls.map(function(u){try{var x=new URL(u,location.href);return x.origin+x.pathname.replace(/\/$/,'')}catch(e){return u}}))).size;ses.current_url=currentUrl;ses.last_activity=now;ses.device=device();ses.browser=browser();set(S,ses);
window.addEventListener('message',function(event){
    if(!event.data||event.data.type!=='ccat:state')return;
    var frame=document.querySelector('#ccat-site iframe[data-view="chat"]');
    if(!frame||!frame.contentWindow||event.source!==frame.contentWindow)return;
    try{
        var hub=new URL(frame.dataset.src);
        if(hub.origin==='null'||event.origin!==hub.origin||hub.searchParams.has('ccat_testing'))return;
    }catch(e){return}
    // ChattyCat sends state on drafts and resets too. Only a fresh outbound visitor turn counts.
    var c=event.data.conversation,turns=c&&c.turns,at=Date.now();
    if(!c||!c.pending||!Number.isFinite(c.pending.started)||Math.abs(at-c.pending.started)>60000||
       !Array.isArray(turns)||!turns.length||!turns[turns.length-1]||turns[turns.length-1].role!=='visitor')return;
    var active=scrubSession(get(S,ses))||ses;
    if(active.chat_after==null||at-active.last_activity>timeout)active.chat_after=active.visited_urls.length;
    active.last_activity=at;
    ses=active;
    set(S,active);
    syncAll();
});
function payload(){
    var active=scrubSession(get(S,ses))||{};
    if(active.chat_after==null||Date.now()-active.last_activity>timeout)delete active.chat_after;
    return JSON.stringify({first_touch:scrubTouch(get(F,{}))||{},last_touch:scrubTouch(get(L,{}))||{},session:active});
}
function ensure(form){if(!form)return null;var i=form.querySelector('input[name="'+field+'"]');if(!i){i=document.createElement('input');i.type='hidden';i.name=field;i.setAttribute('data-cli-payload','1');form.appendChild(i)}i.value=payload();return i}
function inject(form){if(!form)return;ensure(form);if(form.dataset.cliBound==='1')return;form.dataset.cliBound='1';var update=function(){ensure(form)};form.addEventListener('submit',update,true);form.addEventListener('formdata',function(e){var v=payload();ensure(form);if(e.formData)e.formData.set(field,v)},true);form.addEventListener('click',function(e){if(e.target&&e.target.closest&&e.target.closest('button[type="submit"],input[type="submit"],.gform_next_button,.gform_previous_button'))update()},true);form.addEventListener('change',update,true);form.addEventListener('input',update,true)}
function scan(root){var scope=root&&root.querySelectorAll?root:document;scope.querySelectorAll('form[id^="gform_"]').forEach(inject);if(scope.matches&&scope.matches('form[id^="gform_"]'))inject(scope)}
function syncAll(){scan(document);document.querySelectorAll('form[id^="gform_"]').forEach(ensure)}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',syncAll);else syncAll();
document.addEventListener('gform/post_render',syncAll);document.addEventListener('gform/postRender',syncAll);document.addEventListener('gform/page_loaded',syncAll);document.addEventListener('gform/post_page_change',syncAll);document.addEventListener('gform/submission/pre_submission',syncAll);
window.addEventListener('pageshow',syncAll);window.addEventListener('focus',syncAll);setInterval(syncAll,3000);
new MutationObserver(function(ms){ms.forEach(function(m){m.addedNodes.forEach(function(n){if(n.nodeType===1)scan(n)})})}).observe(document.documentElement,{childList:true,subtree:true});})();

