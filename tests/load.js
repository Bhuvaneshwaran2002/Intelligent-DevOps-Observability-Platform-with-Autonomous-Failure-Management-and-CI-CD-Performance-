import http from 'k6/http'
import {sleep,check} from 'k6'
export const options={vus:3,duration:'3m'}
export function setup(){
 const response=http.post('http://localhost:8080/users/login',JSON.stringify({name:'admin',password:__ENV.ADMIN_PASSWORD}),{headers:{'Content-Type':'application/json'}})
 if(response.status!==200)throw Error('Login failed')
 return response.json('token')
}
export default function(token){
 const res=http.get('http://localhost:8080/products',{headers:{Authorization:'Bearer '+token}})
 check(res,{'catalog OK':r=>r.status===200})
 sleep(.4)
}
