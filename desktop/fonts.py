"""Optional: rebuild the bundled WOFF2 from a locally installed variable Noto Sans SC under the OFL."""
from fontTools.ttLib import TTFont
from fontTools import subset
from pathlib import Path
import os,sys
base=Path(__file__).parent
font=TTFont(sys.argv[1] if len(sys.argv)>1 else Path(os.environ['WINDIR'])/'Fonts/NotoSansSC-VF.ttf')
assert font['name'].getDebugName(1)=='Noto Sans SC'
assert 'SIL Open Font License' in font['name'].getDebugName(13)
notice=font['name'].getDebugName(0)
ofl=(base/'licenses/LICENSE-inter').read_text('utf8').split('\n',1)[1]
(base/'licenses/LICENSE-noto').write_text(notice+'\n'+ofl,encoding='utf8')
source=''.join((base/p).read_text('utf8') for p in ['widget.js','mount.js','sidebar.js','dashboard.js','options.js','pricing.js','picker.js','backend/analytics.mjs','../lib/context.mjs'])
source+='优化桌面端工具栏设置新聊天项目会话插件运行环境发送输入下一步消息标题帮助复制最近打开你好当前权限无限制默认当前使用模型已连接标准快速中高低自动助手分析请开始整理代码状态发布前检查工作区文件'
chars={ord(c) for c in source if ord(c)>0x2fff}
options=subset.Options()
options.name_IDs=[0,1,2,3,4,5,6,13,14,16,17,25,256,257]
subsetter=subset.Subsetter(options=options)
subsetter.populate(unicodes=chars)
subsetter.subset(font)
font.flavor='woff2'
font.save(base/'assets/noto.woff2')
for name in ['noto','inter']:
    f=TTFont(base/('assets/'+name+'.woff2'))
    print(f['name'].getDebugName(1),len(f.getBestCmap()),[(a.axisTag,a.minValue,a.maxValue) for a in f['fvar'].axes])
    if name=='noto': assert not chars-set(f.getBestCmap())
    else: assert set(map(ord,'0123456789%'))<=set(f.getBestCmap())
