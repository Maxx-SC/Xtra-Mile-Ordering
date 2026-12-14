import React, {useState} from 'react'
import {ArrowRight, ChartNoAxesCombined, Eye, EyeOff, PackageOpen, ShoppingBasket} from 'lucide-react'
import './portalEntry.css'

function Introduction(){
  return <section className="xm-coast">
    <div className="xm-wordmark">XTRA<span>—</span>MILE<small>BEVERAGE COMPANY</small></div>
    <div className="xm-story">
      <h1>Better beverages.<br/><em>Better business.</em></h1>
      <ul>
        <li><ShoppingBasket/>Browse wholesale pricing and order by the case.</li>
        <li><ChartNoAxesCombined/>Track brand performance and margins.</li>
        <li><PackageOpen/>Request samples for your next menu or shelf.</li>
      </ul>
    </div>
    <div className="xm-harbor" aria-hidden="true"/>
  </section>
}

export default function PortalEntry({authMode,email,setEmail,password,setPassword,fields,details,setDetails,submitAuth,busy,error,notice,switchMode,reset}){
  const registrationFields=fields.flatMap(field=>field[0]==='contact_name'
    ? [['first_name','First name','given-name'],['last_name','Last name','family-name']]
    : [field])
  const login=authMode==='login'
  const [visible,reveal]=useState(false)
  function change(mode){
    reveal(false)
    switchMode(mode)
    window.scrollTo(0,0)
  }
  return <main className="xm-entry">
    <Introduction/>
    <section className="xm-access">
      <div className="xm-form">
        <div className="xm-kicker">Wholesale partner portal</div>
        {authMode==='reset'?reset:<>
          <h2>{login?'Welcome back':'Apply for access'}</h2>
          <p>{login?'Sign in to your Xtra-Mile account.':'Verify your email after applying. We’ll review your business before enabling wholesale pricing.'}</p>
          <form key={authMode} method="post" autoComplete="on" onSubmit={submitAuth}>
            <label>Email address<input id="account-email" name="email" type="email" required placeholder="you@company.com"
              value={email} onChange={e=>setEmail(e.target.value)} autoComplete={login?'username':'email'}/></label>
            <div className="xm-secret">
              <label htmlFor="account-password">Password</label>
              <input id="account-password" name="password" type={visible?'text':'password'} required minLength={6}
                placeholder={login?'Enter your password':'At least 6 characters'} value={password}
                onChange={e=>setPassword(e.target.value)} autoComplete={login?'current-password':'new-password'}/>
              <button type="button" aria-label={visible?'Hide password':'Show password'} onClick={()=>reveal(!visible)}>
                {visible?<EyeOff size={19}/>:<Eye size={19}/>}
              </button>
            </div>
            {login?<div className="xm-options">
              <label><input type="checkbox" name="remember"/>Remember me</label>
              <button type="button" onClick={()=>change('reset')}>Forgot password?</button>
            </div>:
              <div className="xm-company">{registrationFields.map(([key,title,autocomplete])=>
                <label key={key} className={autocomplete||key==='state'||key==='zip_code'?undefined:'xm-wide'}>{key==='phone'?'Phone number':title}
                  <input required name={key} autoComplete={autocomplete} pattern={autocomplete?'.*\\S.*' : undefined} {...(key==='phone'?{
                    type:'tel',autoComplete:'tel',maxLength:35,
                    pattern:'(?:[^0-9]*[0-9]){7,}.*',title:'Enter a phone number with at least 7 digits.'
                  }:{})} value={details[key]||''} onChange={e=>setDetails({...details,[key]:e.target.value})}/>
                </label>)}</div>
            }
            {error&&<div role="alert">{error}</div>}
            {notice&&<div role="status">{notice}</div>}
            <button className="primary" disabled={busy}>{busy?'Please wait…':login?'Sign in':'Request wholesale access'}<ArrowRight size={18}/></button>
          </form>
          <div className="xm-switch">{login?'New to Xtra-Mile?':'Already registered?'}{' '}
            <button onClick={()=>change(login?'register':'login')}>{login?'Apply for wholesale access':'Sign in'}</button>
          </div>
        </>}
      </div>
      <div className="xm-help">Need help? <a href="mailto:hello@xtra-milebeverage.com">hello@xtra-milebeverage.com</a></div>
    </section>
  </main>
}
