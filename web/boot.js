
{
 let preference;
 try{preference=JSON.parse(localStorage.getItem('floating-search-v2'))?.theme}catch{}
 document.documentElement.dataset.theme=['dark','light'].includes(preference)?preference:matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';
}
