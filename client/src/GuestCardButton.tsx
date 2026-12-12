import {useEffect,useRef,useState} from 'react'
import {api} from './api'

type CardButtons={
  isEligible():boolean
  render(target:HTMLElement):Promise<void>
  close():Promise<void>
}
type PayPalCardSdk={
  FUNDING:{CARD:string}
  Buttons(options:{
    fundingSource:string
    createOrder():Promise<string>
    onApprove(data:{orderID:string}):Promise<void>
    onCancel():void
    onError():void
  }):CardButtons
}
type PayPalWindow=Window&{velqozaPayPalCard?:PayPalCardSdk}

export function GuestCardButton({clientId,requestId}:{clientId:string;requestId:string}){
  const target=useRef<HTMLDivElement>(null)
  const [status,setStatus]=useState('Loading secure card payment…')
  useEffect(()=>{
    const container=target.current
    if(!container)return
    const browser=window as PayPalWindow
    const script=document.createElement('script')
    const sdkUrl=new URL('https://www.paypal.com/sdk/js')
    sdkUrl.search=new URLSearchParams({'client-id':clientId,currency:'USD',intent:'capture',components:'buttons'}).toString()
    script.src=sdkUrl.href
    script.dataset.namespace='velqozaPayPalCard'
    let active=true
    let buttons:CardButtons|undefined
    const unavailable='PayPal did not offer card payment for this session. You can still open PayPal Checkout.'
    const show=(message:string)=>{if(active)setStatus(message)}
    const mount=async()=>{
      if(!active)return
      const sdk=browser.velqozaPayPalCard
      if(!sdk){show(unavailable);return}
      buttons=sdk.Buttons({
        fundingSource:sdk.FUNDING.CARD,
        createOrder:async()=>{
          show('')
          try{return (await api.startCheckout(requestId,'guest-card')).orderId}
          catch(error){show(error instanceof Error?error.message:'Could not open card payment.');throw error}
        },
        onApprove:async({orderID})=>{
          show('Confirming your payment…')
          try{
            await api.captureCheckout(orderID)
            if(active)window.location.replace('/purchase-success?order='+encodeURIComponent(orderID))
          }catch{show('Payment could not be confirmed here. Check your purchase history before retrying.')}
        },
        onCancel:()=>show('Card checkout cancelled.'),
        onError:()=>{if(active)setStatus(previous=>previous||'PayPal could not open the card form. Try again or use PayPal Checkout.')}
      })
      if(!buttons.isEligible()){show(unavailable);return}
      await buttons.render(container)
      show('')
    }
    const onLoad=()=>void mount().catch(()=>show(unavailable))
    if(browser.velqozaPayPalCard)onLoad()
    else{
      script.addEventListener('load',onLoad)
      script.addEventListener('error',()=>show(unavailable),{once:true})
      document.head.append(script)
    }
    return ()=>{
      active=false
      script.removeEventListener('load',onLoad)
      script.remove()
      if(buttons)void buttons.close().catch(()=>{})
    }
  },[clientId,requestId])
  return <div><div ref={target}/>{status&&<p role="status" style={{fontSize:13,color:'#ffceb0'}}>{status}</p>}</div>
}
