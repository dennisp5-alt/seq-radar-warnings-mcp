// Weather symbols as one inline SVG sprite (no external requests). Line icons on a 32-unit grid; sun and
// lightning carry the only fills, so the symbol reads at 24 px on a dark background.
const sun='<circle cx="16" cy="16" r="5.5" fill="#F2C14E" stroke="none"/><g stroke="#F2C14E">'+[0,45,90,135,180,225,270,315].map(a=>{const r=Math.PI*a/180,x1=16+Math.cos(r)*8.5,y1=16+Math.sin(r)*8.5,x2=16+Math.cos(r)*11,y2=16+Math.sin(r)*11;return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;}).join('')+'</g>';
const cloudPath='M9.5 25h13a5 5 0 0 0 .6-9.96A7 7 0 0 0 9.8 16.2 4.4 4.4 0 0 0 9.5 25z';
const smallSun='<circle cx="11" cy="11" r="4" fill="#F2C14E" stroke="none"/><g stroke="#F2C14E"><line x1="11" y1="3.5" x2="11" y2="5"/><line x1="3.5" y1="11" x2="5" y2="11"/><line x1="5.7" y1="5.7" x2="6.8" y2="6.8"/><line x1="16.3" y1="5.7" x2="15.2" y2="6.8"/></g>';
const moon='<path d="M15 6.5a7.5 7.5 0 1 0 8.5 9.6A6 6 0 0 1 15 6.5z" fill="#C9D6E3" stroke="none"/>';
const smallMoon='<path d="M10.5 4.5a5.5 5.5 0 1 0 6.2 7 4.4 4.4 0 0 1-6.2-7z" fill="#C9D6E3" stroke="none"/>';
const cloud=(y=0)=>`<path transform="translate(0 ${y})" d="${cloudPath}" fill="#0F2236" stroke="#B9C9D8"/>`;
const drops=(n)=>[[11,27],[16,28],[21,27]].slice(0,n).map(([x,y])=>`<line x1="${x}" y1="${y-1}" x2="${x-1.4}" y2="${y+2.2}" stroke="#4DA8F0"/>`).join('');
const bolt='<path d="M17 22l-3.2 5h3l-1.6 4.2 5-6.2h-3l2-3z" fill="#F2C14E" stroke="none"/>';
export const SYMBOLS={
 sun,
 'clear-night':moon,
 partly:smallSun+cloud(1),
 'partly-night':smallMoon+cloud(1),
 cloud:cloud(-2),
 showers:smallSun+cloud(-2)+drops(2),
 rain:cloud(-3)+drops(3),
 storm:cloud(-4)+bolt
};
export const SKY_NAMES={sun:'Sunny',
 'clear-night':'Clear','partly':'Partly cloudy','partly-night':'Partly cloudy','cloud':'Cloudy','showers':'Showers possible','rain':'Rain','storm':'Storms possible'};
export function sprite(){
 return '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>'+
  Object.entries(SYMBOLS).map(([k,v])=>`<symbol id="wx-${k}" viewBox="0 0 32 32" fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${v}</symbol>`).join('')+
  '<symbol id="i-drop" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M8 2.2C6 5 4.3 7.2 4.3 9.4a3.7 3.7 0 0 0 7.4 0C11.7 7.2 10 5 8 2.2z"/></symbol>'+
  '<symbol id="i-wind" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M2 6h8.5a2 2 0 1 0-2-2M2 10h11a2 2 0 1 1-2 2"/></symbol>'+
  '<symbol id="i-gauge" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M2.5 11a5.5 5.5 0 1 1 11 0"/><path d="M8 11l2.6-3.2"/></symbol>'+
  '<symbol id="i-menu" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 6h14M3 10h14M3 14h14"/></symbol>'+
  '<symbol id="i-ext" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3H3v10h10v-3M9 3h4v4M13 3L7.5 8.5"/></symbol>'+
  '</defs></svg>';
}
export const icon=(name,{size=28,label=null}={})=>`<svg class="wx" width="${size}" height="${size}"${label?` role="img" aria-label="${label}"`:' aria-hidden="true"'}><use href="#wx-${name}"/></svg>`;
export const glyph=(name,size=14)=>`<svg class="glyph" width="${size}" height="${size}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
