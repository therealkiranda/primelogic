import type {Product} from '../data/catalog';
export type CartLine={slug:string;quantity:number};
const KEY='primelogic_cart_v1';
export function getCart():CartLine[]{try{return JSON.parse(localStorage.getItem(KEY)||'[]') as CartLine[]}catch{return []}}
export function addCart(product:Product){const cart=getCart();const line=cart.find(x=>x.slug===product.slug);if(line)line.quantity++;else cart.push({slug:product.slug,quantity:1});localStorage.setItem(KEY,JSON.stringify(cart));window.dispatchEvent(new Event('pl-cart-change'))}
export function clearCart(){localStorage.removeItem(KEY);window.dispatchEvent(new Event('pl-cart-change'))}
