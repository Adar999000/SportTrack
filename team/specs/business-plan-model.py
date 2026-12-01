import math
FX=3.7
def net(gross_ils):
    g=gross_ils/FX; return (gross_ils/1.18 - (0.05*g+0.50)*FX)
NM,NY,NF=net(19.90),net(149)/12,net(9.90)
MSG=(2000*0.4+300*1.6)/1e6
FOOD=0.01   # USD per food-photo analysis (about 1 cent, planning figure from the chief; verify with real spend in the admin screen)
sc={
 'cautious':dict(T=.10,P=.10,churn=.12,mon=.75,act=.30,fm=10,pm=40,ph=20,ff=4),
 'base':    dict(T=.18,P=.15,churn=.08,mon=.60,act=.40,fm=15,pm=60,ph=40,ff=8),
 'optim':   dict(T=.28,P=.20,churn=.05,mon=.50,act=.50,fm=20,pm=80,ph=60,ff=12),
}
fixed={100:1,1000:46,10000:96}
def model(N,s,fx=None):
    p=sc[s]; share=p['T']*p['P']; payers=N*share
    f=min(payers,100); r=payers-f
    gross = f*9.90 + r*(p['mon']*19.90 + (1-p['mon'])*149/12)
    netrev= f*NF + r*(p['mon']*NM+(1-p['mon'])*NY)
    ai = (((N*p['act']-payers)*p['fm'] + payers*p['pm'])*MSG + ((N*p['act']-payers)*p['ff'] + payers*p['ph'])*FOOD)*FX
    fixc=(fixed[N] if fx is None else fx)*FX
    return dict(payers=payers,share=share*100,gross=gross,net=netrev,ai=ai,fixed=fixc,profit=netrev-ai-fixc,arpu=netrev/payers if payers else 0)
print("net/mo monthly,yearly,founding",round(NM,2),round(NY,2),round(NF,2),"msg usd",round(MSG,5),"msg ils",round(MSG*FX,4))
for N in (100,1000,10000):
    for s in sc:
        m=model(N,s); print(N,s,{k:round(v,1) for k,v in m.items()})
for s,p in sc.items():
    blend=p['mon']*NM+(1-p['mon'])*NY; ai=(p['pm']*MSG+p['ph']*FOOD)*FX
    print(s,"blend net/mo",round(blend,2),"ai/payer",round(ai,2),"LTV",round((blend-ai)/p['churn']),"months",round(1/p['churn'],1))
for s,p in sc.items():
    for fx in (1,46,96):
        lo=None
        for N in range(10,300001,10):
            if model(N,s,fx=fx)['profit']>=0: lo=N;break
        print("BE",s,"fixed$",fx,"registered",lo,"payers",round(lo*p['T']*p['P'],1) if lo else None)
p=sc['base']; blend=p['mon']*NM+(1-p['mon'])*NY; ai=(p['pm']*MSG+p['ph']*FOOD)*FX
n=math.ceil((10000+96*FX)/(blend-ai)); print("payers for 10k ILS profit base:",n,"registered",math.ceil(n/(p['T']*p['P'])))
print("founding forgone vs regular base:",round((blend-NF)*100))
print("---- breakdown")
for s in sc:
  for N in (100,1000,10000):
    m=model(N,s); vat=m['gross']-m['gross']/1.18; fee=m['gross']/1.18-m['net']
    print(s,N,"payers",round(m['payers']),"gross",round(m['gross']),"vat",round(vat),"fee",round(fee),"net",round(m['net']),"ai",round(m['ai']),"fixed",round(m['fixed']),"profit",round(m['profit']))
print("worst-case ai 10k active cap ILS", round(10000*0.4*(150*MSG+90*FOOD)*FX), "1k", round(1000*0.4*(150*MSG+90*FOOD)*FX))
print("ai usd base 1k", round(model(1000,'base')['ai']/FX,1), "10k", round(model(10000,'base')['ai']/FX,1))
