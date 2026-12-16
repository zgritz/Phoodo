const symbols={
 journal:'<rect x="5" y="3" width="15" height="18" rx="3"/><path d="M3 8h4m-4 4h4m-4 4h4m4-8h5m-5 4h3"/>',
 chart:'<path d="M4 20V10m8 10V4m8 16v-7" stroke-width="3.2"/>',
 gear:'<path d="m9.5 4 .9-2h3.2l.9 2 2 .9 2.1-.7 2.2 2.3-.7 2.1.9 2 2 .8v3l-2 .8-.9 2 .7 2.1-2.2 2.2-2.1-.7-2 .9-.9 2h-3.2l-.9-2-2-.9-2.1.7-2.2-2.2.7-2.1-.9-2-2-.8v-3l2-.8.9-2-.7-2.1 2.2-2.3 2.1.7Z" transform="translate(1.2 .4) scale(.9)"/><circle cx="12" cy="12" r="3.3"/>',
 prev:'<path d="m14.5 6-6 6 6 6"/>',next:'<path d="m9.5 6 6 6-6 6"/>',down:'<path d="m6 9 6 6 6-6"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7.5 3v4m9-4v4M3 10h18m-13 5h3m3 0h2"/>',
 camera:'<path d="M7 6 8.4 4h7.2L17 6h2.5Q22 6 22 9v9q0 2.5-2.5 2.5h-15Q2 20.5 2 18V9q0-3 2.5-3Z"/><circle cx="12" cy="13" r="4.2"/><path d="M18.6 9h.1"/>',
 mic:'<rect x="8.5" y="2" width="7" height="13" rx="3.5"/><path d="M5 11.5a7 7 0 0 0 14 0M12 19v3m-3 0h6"/>',
 text:'<path d="M3 8V4h18v4M12 4v16M8.5 20h7"/>',
 code:'<path d="M2 8V4h4m12 0h4v4M2 16v4h4m12 0h4v-4M6 8v8M9 8v8m3-8v8m3-8v8m3-8v8"/><path d="M9 8v8m6-8v8" stroke-width="2.6"/>',
 repeat:'<path d="M3 12a9 9 0 1 1 2.7 6.4M3 5v7h7M12 7v5l3 1.8"/>',
 check:'<path d="m4 13 5 5L20 6" stroke-width="2.5"/>',x:'<path d="m6 6 12 12M6 18 18 6"/>',
 trash:'<path d="M3 6h18M5 6l1 15h12l1-15M9 6V3h6v3m-5 4v7m4-7v7"/>',
 plus:'<path d="M5 12h14M12 5v14"/>',
 lock:'<rect x="4" y="10" width="16" height="11" rx="3"/><path d="M7 10V7a5 5 0 0 1 10 0v3m-5 4v3"/>',
 weight:'<rect x="2.5" y="3" width="19" height="18" rx="4"/><path d="M6.5 8Q12 4 17.5 8l-2.8 4h-5.4ZM12 12l1-3"/>',
 edit:'<path d="M3 21l5-1L21 7l-4-4L4 16Zm11-15 4 4"/>',
 download:'<path d="M12 3v12M7 10l5 5 5-5M4 16v5h16v-5"/>',
 share:'<path d="M7 10H4v11h16V10h-3M7 7l5-5 5 5m-5-5v13"/>',
 copy:'<rect x="8" y="8" width="13" height="13" rx="3"/><path d="M16 5q0-2-3-2H6Q3 3 3 6v7q0 3 2 3"/>',
 flip:'<path d="m3 4 1 6 6-1m11 11-1-6-6 1M4 10a8.5 8.5 0 0 1 15-3m1 7a8.5 8.5 0 0 1-15 3"/>',
 image:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="2"/><path d="m3 17 5-4 4 4 4-6 5 5"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.5"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
 restore:'<path d="m7 8 5-5 5 5m-5-5v12M4 15v6h16v-6"/>',
};
export function i(key,n=22){
  return `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${symbols[key]||''}</svg>`;
}
