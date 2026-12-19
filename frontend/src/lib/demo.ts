export const demoMode = import.meta.env.VITE_DEMO_MODE !== 'false';
export const money = (value:number, currency='USD') => new Intl.NumberFormat('en-US',{style:'currency',currency,maximumFractionDigits:0}).format(value);
export const initials = (name:string) => name.split(' ').map(x=>x[0]).join('').slice(0,2).toUpperCase();
export const demoUser = {name:'Alex Morgan',email:'alex@example.com',company:'Example Hospitality Group'};
export const demoOrders = [
 {id:'PL-2026-1048',product:'Hotel Management System',date:'Dec 12, 2026',amount:299,status:'Active'},
 {id:'PL-2026-0982',product:'HostPanel',date:'Nov 28, 2026',amount:149,status:'Pending'}
];
export const demoLicenses = [
 {key:'PL-HMS-XXXX-7K2P-9M4Q',product:'Hotel Management System',type:'Annual',expires:'Dec 12, 2027',status:'Active'},
 {key:'PL-HP-XXXX-2D8F-6R1A',product:'HostPanel',type:'Annual',expires:'Nov 28, 2027',status:'Pending'}
];
