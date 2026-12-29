"""Read fixed public sources only. Changed pages and new links require editorial review."""
import html, sys, json, os, datetime, hashlib, re, subprocess
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from html.parser import HTMLParser

root=Path(os.getenv('DATA','.local'))
output=root/'watch.json'
old=json.loads(output.read_text()) if output.exists() else {}
today=datetime.date.today().isoformat()
if old.get('day')==today and '--force' not in sys.argv:
    sys.exit()
rows=json.loads(subprocess.check_output(['node','--input-type=module','-e',
    "import rows from './seed.js'; console.log(JSON.stringify(rows))"]))
sources={r['url']:r['org'] for r in rows}
indexes={
    "https://www.scottishopera.org.uk/vacancies/":("Scottish Opera",r"^/vacancies/.*(sing|chorus|pian|conduct|artist|repet|opera|vocal|coach|director)"),
    "https://www.operadeparis.fr/artistes/concours-et-auditions":("Opéra national de Paris",r"^/artistes/concours-et-auditions/(?!ballet|orchestre).+"),
    "https://berlinoperaacademy.com/":("Berlin Opera Academy",r"^/(?:opera-summer|summer-opera|intensive-vocal).*html"),
}
class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links=set()
    def handle_starttag(self,tag,attrs):
        href=dict(attrs).get('href')
        if tag=='a' and href:
            self.links.add(urljoin(u,href).split('#')[0].split('?')[0])

known={s.rstrip('/') for s in sources}
snapshots=dict(old.get('snapshots',{}))
issues=[]
for u in list(sources)+list(indexes):
    try:
        raw=subprocess.check_output(['curl','--proto','=https','--proto-redir','=https','-fsSL','--max-time','18','--max-filesize','6000000',u],stderr=subprocess.DEVNULL).decode('utf8','replace')
        body=re.sub(r'<!--.*?-->|<(script|style|svg|nav|footer|header)\b.*?</\1>', ' ',raw,flags=re.S|re.I)
        text=' '.join(html.unescape(re.sub('<[^>]+>',' ',body)).split())
        if len(text)<180 or re.search(r'just a moment\.\.\.|verify you are human',text,re.I):
            raise ValueError('unavailable')
        if u in indexes:
            links=Links()
            links.feed(body)
            org,pattern=indexes[u]
            for link in sorted(links.links):
                parts=urlsplit(link)
                if parts.scheme=='https' and parts.netloc==urlsplit(u).netloc and re.search(pattern,parts.path) and link.rstrip('/') not in known:
                    issues.append(dict(url=link,org=org,reason='Новая ссылка · проверить условия'))
        else:
            # Track dates, fee and eligibility evidence; ignore site decoration.
            evidence=re.findall(r'[^.]{0,32}(?:202[6-9]|deadline|€|£|\$|age limit|eligib|right to work|candidature|nationality|closed)[^.]{0,65}',text,re.I)
            if not evidence:
                raise ValueError('no evidence')
            stamp=hashlib.sha256(str(evidence).encode()).hexdigest()
            if u in snapshots and snapshots[u]!=stamp:
                issues.append(dict(url=u,org=sources[u],reason='Изменились условия или даты · сравнить'))
            else:
                snapshots[u]=stamp
    except (ValueError,subprocess.SubprocessError):
        issues.append(dict(url=u,org=sources.get(u) or indexes[u][0],reason='Источник недоступен · перепроверить вручную'))
payload=dict(day=today,issues=issues,snapshots=snapshots)
tmp=output.with_suffix('.tmp')
tmp.write_text(json.dumps(payload,ensure_ascii=False))
tmp.replace(output)
print(today,len(snapshots),'sources,',len(issues),'pending')
