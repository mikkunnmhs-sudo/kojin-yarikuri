// Firebase のウェブアプリ設定と公開鍵だけを指定する
const ykDeliveryEnabled=true;
self.personalConfig=ykDeliveryEnabled ? {
  firebase:{
    apiKey:'AIzaSyChl6ffhwGJpsuiB60pNwHkjKCvdG4ts9o',
    projectId:'yarikuri-notify',
    messagingSenderId:'398654188974',
    appId:'1:398654188974:web:c4f45836dedfea43c8ac3f'
  },
  vapidKey:'BGCm6GOWaXHoALoo7qJKjUJGswEwJlRPA3Ivm2upAwcx6LFmGJeUsZm_q4u-dzwKUjkmgpdkuDgXRew2tlF5HdA'
}:null;

function personalNotice(payload,base){
  const d=payload.data||{};
  if(d.channel!=='personal')return null;
  return [d.title||'個人やりくり',{body:d.body||'記録を確認してください',icon:new URL('icon.png',base).href,tag:d.tag}];
}
if(typeof window==='undefined'){
  self.addEventListener('notificationclick',event=>{
    event.notification.close();
    event.waitUntil(self.clients.openWindow(self.registration.scope));
  });
  importScripts('https://www.gstatic.com/firebasejs/10.13.2/firebase-app-compat.js','https://www.gstatic.com/firebasejs/10.13.2/firebase-messaging-compat.js');
  firebase.initializeApp(self.personalConfig.firebase);
  firebase.messaging().onBackgroundMessage(payload=>{
    const n=personalNotice(payload,self.registration.scope);
    if(n)return self.registration.showNotification(...n);
  });
}else{
  (async()=>{
    const info=$('pushInfo'),button=$('pushToggle'),verify=$('pushVerify'),pin=$('pushPin'),box=$('pushBox');
    const say=s=>info.textContent=s;
    const key='kojin.personal.push.v1';
    const sdk='https://www.gstatic.com/firebasejs/10.13.2/firebase-';
    let pending='',messaging,sw,api,token='';
    if(!window.isSecureContext||!('Notification' in window)||!navigator.serviceWorker||!window.PushManager){
      say('iPhoneではSafariで「ホーム画面に追加」し、追加したアイコンから開いてください。');
      return;
    }
    if(/iPhone|iPad|iPod/.test(navigator.userAgent)&&!navigator.standalone&&!matchMedia('(display-mode: standalone)').matches){
      say('Safariで「ホーム画面に追加」し、追加したアイコンから通知を設定してください。');return;
    }
    const rpc=async(action,t,code)=>{
      if(!K||!D)throw Error('家計簿の読み込み後にお試しください。');
      const response=await fetch(API,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({fn:'apiPersonalDevice',args:[K,t,action,code]})});
      const j=await response.json();
      if(!j.ok)throw Error(j.error||'登録内容を確認してください。');
      return j.data;
    };
    const display=()=>{
      verify.hidden=!pending;button.hidden=false;
      button.textContent=token?'この端末の通知を停止':pending?'コードを再送':'通知を受け取る';
      say(token?'この端末に登録済みです。':pending?'本人のメールに届いた6桁のコードを入力してください。10分間有効です。':'登録時に本人のメールへ確認コードを送ります。');
      if(Notification.permission==='denied')say('端末の設定で個人やりくりの通知を許可してください。');
    };
    async function startMessaging(){
      sw=await navigator.serviceWorker.register('./personal-notify.js',{scope:'./',updateViaCache:'none'});
      await navigator.serviceWorker.ready;
      const {initializeApp}=await import(sdk+'app.js');
      api=await import(sdk+'messaging.js');
      messaging=api.getMessaging(initializeApp(self.personalConfig.firebase,'kojin'));
      api.onMessage(messaging,payload=>{
        const n=personalNotice(payload,sw.scope);if(n)return sw.showNotification(...n);
      });
    }
    async function working(f){
      button.disabled=$('pushVerifyBtn').disabled=true;
      try{await f();}catch(e){say(e.message&&/[ぁ-ん一-龥]/.test(e.message)?e.message:'通知サービスに接続できませんでした。もう一度お試しください。');}
      finally{button.disabled=$('pushVerifyBtn').disabled=false;}
    }
    try{
      token=localStorage.getItem(key)||'';
      await startMessaging();
      button.onclick=()=>working(async()=>{
        if(token){
          await rpc('off',token);token='';localStorage.removeItem(key);display();
          try{await api.deleteToken(messaging);}catch{}
          return;
        }
        if(await Notification.requestPermission()!=='granted')return say('端末の設定で通知を許可してください。');
        const t=await api.getToken(messaging,{vapidKey:self.personalConfig.vapidKey,serviceWorkerRegistration:sw});
        if(!t)throw Error('通知先を取得できませんでした。');
        if((await rpc('check',t)).active){token=t;localStorage.setItem(key,t);display();return;}
        await rpc('start',t);pending=t;pin.value='';display();pin.focus();
      });
      $('pushVerifyBtn').onclick=()=>working(async()=>{
        if(!/^[0-9]{6}$/.test(pin.value.trim()))return say('6桁のコードを入力してください。');
        const ok=await rpc('verify',pending,pin.value.trim());
        if(!ok.active)throw Error('通知先を登録できませんでした。再登録してください。');
        token=pending;pending='';pin.value='';localStorage.setItem(key,token);display();
        if(!ok.test)say('端末は登録済みですがテスト通知を送信できませんでした。');
      });
      display();
      box.addEventListener('toggle',async()=>{
        if(box.open&&token&&K&&D)try{
          if(!(await rpc('check',token)).active){localStorage.removeItem(key);token='';display();}
        }catch{say('登録状態を確認できませんでした。');}
      });
    }catch{say('通知の準備ができませんでした。アプリを再読み込みしてください。');}
  })();
}
