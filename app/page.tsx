'use client';

import { useState, useEffect } from 'react';
import { 
  saveVolumes, loadVolumes, saveChapterContent, loadChapterContent,
  getMemoryContent, saveMemoryFiles, loadMemoryFiles, saveMemoryContent,
  saveAiConfig, loadAiConfig, saveChatMessage, loadChatHistory, clearChatHistory,
  saveChapterOutline, loadChapterOutline, saveAllOutlines,
  loadWrittenChapterMeta, saveWrittenChapterMeta, getAllWrittenChapterMetas,
  saveMemorySummary, loadMemorySummary,
  type Volume, type Chapter, type ChatMessage, type MemoryFile
} from '@/lib/db';
import { parseDocx, parseTxt, parseExcelOutline, numberToChinese } from '@/lib/fileParser';

export default function Home() {
  // ... 其他状态（保持不变）...
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [volumes, setVolumes] = useState<Volume[]>([]);
  const [currentSelect, setCurrentSelect] = useState<{ id: number; type: string; name?: string; chapterNumber?: number } | null>(null);
  const [memoryData, setMemoryData] = useState<{ files: MemoryFile[]; content: string }>({ files: [], content: "" });
  const [memoryFileList, setMemoryFileList] = useState<MemoryFile[]>([]);
  const [aiConfig, setAiConfig] = useState({ platform: "glm", key: "", url: "", model: "glm-4-flash" });
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [currentWordLimit, setCurrentWordLimit] = useState(2000);
  const [novelContent, setNovelContent] = useState("");
  const [aiResult, setAiResult] = useState("");
  const [chatInput, setChatInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [outlineSetting, setOutlineSetting] = useState("");
  const [roleSetting, setRoleSetting] = useState("");
  const [worldSetting, setWorldSetting] = useState("");
  const [styleSetting, setStyleSetting] = useState("");
  const [toolMessages, setToolMessages] = useState<{ role: string; content: string }[]>([]);
  const [toolInput, setToolInput] = useState("");
  const [isToolLoading, setIsToolLoading] = useState(false);
  
  const [memorySummary, setMemorySummary] = useState<string>("");
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [editingSummary, setEditingSummary] = useState(false);
  const [importMode, setImportMode] = useState<'append' | 'replace'>('append'); // 新增模式状态

  const [chapterOutlinesMap, setChapterOutlinesMap] = useState<Map<number, string>>(new Map());
  const [writtenChapterNumbers, setWrittenChapterNumbers] = useState<Set<number>>(new Set());

  // 初始化加载（不变）
  useEffect(() => {
    const loadData = async () => {
      const savedTheme = localStorage.getItem('novelTheme') as 'light' | 'dark' || 'light';
      setTheme(savedTheme);
      const savedVolumes = await loadVolumes();
      if (savedVolumes.length > 0) {
        setVolumes(savedVolumes);
        const metas = await getAllWrittenChapterMetas();
        setWrittenChapterNumbers(new Set(metas.map(m => m.chapterNumber)));
      }
      const config = await loadAiConfig();
      if (config) setAiConfig(config);
      const history = await loadChatHistory();
      if (history.length) setChatHistory(history);
      const memoryFiles = await loadMemoryFiles();
      if (memoryFiles.length) {
        setMemoryFileList(memoryFiles);
        const content = await getMemoryContent();
        setMemoryData({ files: memoryFiles, content });
      }
      const summary = await loadMemorySummary();
      if (summary) setMemorySummary(summary);
    };
    loadData();
  }, []);

  // 自动保存卷章（不变）
  useEffect(() => {
    if (volumes.length) saveVolumes(volumes);
  }, [volumes]);

  // 自动保存章节内容（不变）
  useEffect(() => {
    const saveCurrentContent = async () => {
      if (currentSelect?.type === 'chap' && novelContent) {
        await saveChapterContent(currentSelect.id, novelContent);
        if (currentSelect.chapterNumber) {
          await saveWrittenChapterMeta({
            chapterNumber: currentSelect.chapterNumber,
            title: currentSelect.name || '',
            content: novelContent
          });
          setWrittenChapterNumbers(prev => new Set(prev).add(currentSelect.chapterNumber!));
          const maxWritten = Math.max(...Array.from(writtenChapterNumbers), currentSelect.chapterNumber);
          if (currentSelect.chapterNumber === maxWritten) {
            const nextOutline = chapterOutlinesMap.get(currentSelect.chapterNumber + 1);
            if (nextOutline) setOutlineSetting(nextOutline);
          }
        }
      }
    };
    const timer = setTimeout(saveCurrentContent, 1000);
    return () => clearTimeout(timer);
  }, [novelContent, currentSelect, chapterOutlinesMap, writtenChapterNumbers]);

  // ===================== 大纲导入（不变） =====================
  const handleOutlineImport = async (file: File) => {
    try {
      const { chapters } = await parseExcelOutline(file);
      if (!chapters.length) {
        alert("未识别到任何章节");
        return;
      }
      const newVolumes: Volume[] = [{ id: Date.now(), name: "默认卷", chapters: [] }];
      const outlinesMap = new Map<number, string>();
      for (const chap of chapters) {
        const chineseNum = numberToChinese(chap.number);
        const fullName = chap.title ? `第${chineseNum}章 ${chap.title}` : `第${chineseNum}章`;
        const newChapter: any = {
          id: Date.now() + Math.random(),
          name: fullName,
          chapterNumber: chap.number,
          outline: chap.outline
        };
        newVolumes[0].chapters.push(newChapter);
        outlinesMap.set(chap.number, chap.outline);
        await saveChapterOutline(chap.number, chap.outline);
      }
      setVolumes(newVolumes);
      setChapterOutlinesMap(outlinesMap);
      await saveAllOutlines(outlinesMap);
      alert(`成功导入 ${chapters.length} 个章节`);
    } catch (err) {
      alert("导入失败：" + err);
    }
  };

  // ===================== 记忆库导入（支持新增/替换模式） =====================
  const handleMemoryImport = async (files: FileList) => {
    const newFiles: MemoryFile[] = [];
    let allContent = "";
    for (const file of Array.from(files)) {
      try {
        let text = "";
        if (file.name.endsWith('.docx')) text = await parseDocx(file);
        else if (file.name.endsWith('.txt')) text = await parseTxt(file);
        else continue;
        newFiles.push({ name: file.name, content: text, size: text.length, uploadedAt: Date.now() });
        allContent += `【${file.name}】\n${text}\n\n`;
      } catch(e) { console.error(e); }
    }
    if (newFiles.length === 0) {
      alert("没有识别到有效文件（仅支持 .docx 和 .txt）");
      return;
    }
    let updatedFiles: MemoryFile[];
    let updatedContent: string;
    if (importMode === 'replace') {
      // 替换模式：清空旧数据，只保留新导入的
      updatedFiles = newFiles;
      updatedContent = allContent;
    } else {
      // 新增模式：追加
      updatedFiles = [...memoryFileList, ...newFiles];
      updatedContent = memoryData.content + "\n\n" + allContent;
    }
    setMemoryFileList(updatedFiles);
    setMemoryData({ files: updatedFiles, content: updatedContent });
    await saveMemoryFiles(updatedFiles);
    await saveMemoryContent(updatedContent);
    alert(`成功导入 ${newFiles.length} 个文件（${importMode === 'replace' ? '替换' : '新增'}模式）`);
  };

  // 清空记忆库
  const clearMemoryLibrary = async () => {
    if (!confirm("⚠️ 确定要清空所有记忆库文件吗？此操作不可撤销。")) return;
    await saveMemoryFiles([]);          // 清空 IndexedDB 中的 memoryFiles 表
    await saveMemoryContent("");        // 清空 localStorage 中的备份
    setMemoryFileList([]);
    setMemoryData({ files: [], content: "" });
    // 同时清空摘要（因为前文没了）
    setMemorySummary("");
    await saveMemorySummary("");
    alert("记忆库已清空");
  };

  // 生成记忆库摘要（不变）
const generateMemorySummary = async () => {
  if (!memoryData.content || memoryData.content.length < 500) {
    alert("记忆库内容不足500字，请先导入更多前文");
    return;
  }
  setIsSummarizing(true);
  setMemorySummary("正在分析记忆库内容，请耐心等待...（可能需要几十秒）");
  
  try {
    const fullText = memoryData.content;
    const CHUNK_SIZE = 12000; // 每块约1.2万字符（约4-6章）
    const chunks: string[] = [];
    for (let i = 0; i < fullText.length; i += CHUNK_SIZE) {
      chunks.push(fullText.slice(i, i + CHUNK_SIZE));
    }
    
    // 并发请求限制（避免 API 限流）
    const summaryChunks: string[] = [];
    for (let idx = 0; idx < chunks.length; idx++) {
      setMemorySummary(`正在处理第 ${idx+1}/${chunks.length} 部分...`);
      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'summarize',
          contentForSummary: chunks[idx],
          // 自定义提示词，要求提取该部分的关键剧情、人物状态、时间线
        })
      });
      const data = await res.json();
      if (data.content) {
        summaryChunks.push(data.content);
      } else {
        summaryChunks.push(`【第${idx+1}部分摘要失败】`);
      }
    }
    
    // 合并所有分块摘要，生成最终总摘要
 if (chunks.length > 1) {
  setMemorySummary("正在整合所有部分摘要...");
  const finalRes = await fetch('/api/ai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'summarize',
      contentForSummary: combined,
      extraPrompt: "请将以上多个部分的摘要融合成一个连贯的、结构化的完整摘要。必须包含所有部分的重要信息，不要遗漏早期章节的内容。最终摘要应包括：主角状态、故事时间线、关键人物状态表、世界观现状。"
    })
  });
  const finalData = await finalRes.json();
  if (finalData.content) finalSummary = finalData.content;
}   
    
    setMemorySummary(finalSummary);
    await saveMemorySummary(finalSummary);
    alert(`记忆库摘要生成完成，共处理 ${chunks.length} 个片段`);
  } catch (err) {
    console.error(err);
    setMemorySummary("生成失败，请检查网络或稍后重试");
  } finally {
    setIsSummarizing(false);
  }
};  

  // ===================== AI 识别写作设定（不变） =====================
  const analyzeWithAI = async (type: 'characters'|'world'|'style') => {
    if (!memoryData.content || memoryData.content.length < 100) {
      alert("记忆库内容不足100字，请先导入记忆库");
      return;
    }
    setIsLoading(true);
    let setter: (v: string)=>void;
    if (type === 'characters') setter = setRoleSetting;
    else if (type === 'world') setter = setWorldSetting;
    else setter = setStyleSetting;
    setter("AI 分析中...");
    try {
      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'analyze',
          analyzeType: type,
          messages: [{ role: 'user', content: memoryData.content.slice(0, 8000) }]
        })
      });
      const data = await res.json();
      setter(data.content || "分析失败");
    } catch (err) {
      setter("分析失败，请重试");
    } finally {
      setIsLoading(false);
    }
  };

  // 选中章节（不变）
  const selectNode = async (id: number, type: string, name: string = "", chapterNumber?: number) => {
    if (currentSelect?.type === 'chap' && novelContent) {
      await saveChapterContent(currentSelect.id, novelContent);
    }
    setCurrentSelect({ id, type, name, chapterNumber });
    if (type === "chap") {
      let content = await loadChapterContent(id);
      if (!content && chapterNumber) {
        const written = await loadWrittenChapterMeta(chapterNumber);
        if (written?.content) content = written.content;
        else if (memoryData.content) {
          const searchKey = name.replace(/^第[一二三四五六七八九十百千万\d]+章\s*/, '');
          const idx = memoryData.content.indexOf(searchKey);
          if (idx !== -1) {
            const start = Math.max(0, idx - 200);
            const end = Math.min(memoryData.content.length, idx + 1000);
            content = `【记忆库匹配】\n${memoryData.content.slice(start, end)}`;
          }
        }
      }
      setNovelContent(content || "");
      if (chapterNumber && chapterOutlinesMap.has(chapterNumber)) {
        setOutlineSetting(chapterOutlinesMap.get(chapterNumber)!);
      } else {
        setOutlineSetting("");
      }
      const maxWritten = writtenChapterNumbers.size ? Math.max(...writtenChapterNumbers) : 0;
      if (chapterNumber === maxWritten + 1 && chapterOutlinesMap.has(chapterNumber)) {
        setOutlineSetting(chapterOutlinesMap.get(chapterNumber)!);
      }
    } else {
      setNovelContent("");
    }
  };

  // 卷章管理（不变）
  const addVolume = () => {
    const name = prompt("卷名称");
    if (name) setVolumes([...volumes, { id: Date.now(), name, chapters: [] }]);
  };
  const addChapter = () => {
    if (!currentSelect || currentSelect.type !== "vol") return alert("请先选中卷");
    const name = prompt("章节名");
    if (name) {
      const newVolumes = volumes.map(v => v.id === currentSelect.id
        ? { ...v, chapters: [...v.chapters, { id: Date.now(), name }] }
        : v);
      setVolumes(newVolumes);
    }
  };
  const deleteNode = () => {
    if (!currentSelect) return;
    if (currentSelect.type === "vol") {
      setVolumes(volumes.filter(v => v.id !== currentSelect.id));
      setCurrentSelect(null);
    } else {
      setVolumes(volumes.map(v => ({ ...v, chapters: v.chapters.filter(c => c.id !== currentSelect.id) })));
      setCurrentSelect(null);
    }
    setNovelContent("");
  };
  const clearAll = () => {
    if (confirm("清空所有卷章？")) {
      setVolumes([]);
      setCurrentSelect(null);
      setNovelContent("");
    }
  };

  // AI 生成内容（使用摘要）
  const generateContent = async () => {
    if (!novelContent.trim()) return alert("请输入章节内容作为上下文");
    setIsLoading(true);
    setAiResult("思考中...");
    try {
      let systemMsg = `写作要求：${outlineSetting || "无"}。人物设定：${roleSetting || "无"}。世界观：${worldSetting || "无"}。文风：${styleSetting || "标准"}`;
      if (memorySummary) {
        systemMsg += `\n\n【前情提要/记忆库摘要】\n${memorySummary}`;
      }
      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [
            { role: 'system', content: systemMsg },
            { role: 'user', content: `请根据以上设定和前情，续写小说（${currentWordLimit}字左右）：\n${novelContent.slice(0,2000)}` }
          ],
          maxTokens: currentWordLimit
        })
      });
      const data = await res.json();
      setAiResult(data.content || "生成失败");
    } catch (err) {
      setAiResult("生成失败，请重试");
    } finally {
      setIsLoading(false);
    }
  };

  // AI 对话（不变）
  const sendChat = async () => {
    if (!chatInput.trim()) return;
    const userMsg = chatInput.trim();
    setChatHistory(prev => [...prev, { type: 'user', content: userMsg, timestamp: Date.now() }]);
    setChatInput("");
    setChatHistory(prev => [...prev, { type: 'ai', content: "思考...", timestamp: Date.now() }]);
    try {
      let systemMsg = `当前小说设定：大纲：${outlineSetting}\n人物：${roleSetting}\n世界观：${worldSetting}`;
      if (memorySummary) systemMsg += `\n【前情提要】${memorySummary}`;
      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [
            { role: 'system', content: systemMsg },
            { role: 'user', content: userMsg }
          ],
          maxTokens: 1000
        })
      });
      const data = await res.json();
      setChatHistory(prev => {
        const newH = [...prev];
        newH[newH.length-1] = { type: 'ai', content: data.content || "失败", timestamp: Date.now() };
        return newH;
      });
    } catch (err) {
      setChatHistory(prev => {
        const newH = [...prev];
        newH[newH.length-1] = { type: 'ai', content: "网络错误", timestamp: Date.now() };
        return newH;
      });
    }
  };
  const clearChat = async () => {
    await clearChatHistory();
    setChatHistory([]);
  };
  const saveConfig = async () => {
    await saveAiConfig({ id:1, ...aiConfig });
    alert("配置已保存");
  };

  // 工具箱对话（不变）
  const sendToolMessage = async () => {
    if (!toolInput.trim()) return;
    const userMsg = toolInput.trim();
    setToolMessages(prev => [...prev, { role: 'user', content: userMsg }]);
    setToolInput("");
    setToolMessages(prev => [...prev, { role: 'assistant', content: "思考..." }]);
    setIsToolLoading(true);
    try {
      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [
            { role: 'system', content: `你是写作助手。参考前情：${memorySummary || "无"}` },
            ...toolMessages,
            { role: 'user', content: userMsg }
          ],
          maxTokens: 1500
        })
      });
      const data = await res.json();
      setToolMessages(prev => {
        const newH = [...prev];
        newH[newH.length-1] = { role: 'assistant', content: data.content || "失败" };
        return newH;
      });
    } catch (err) {
      setToolMessages(prev => {
        const newH = [...prev];
        newH[newH.length-1] = { role: 'assistant', content: "网络错误" };
        return newH;
      });
    } finally {
      setIsToolLoading(false);
    }
  };
  const clearToolMessages = () => setToolMessages([]);

  // 渲染目录树（不变）
  const TreeView = () => (
    <div style={{ flex:1, overflowY:'auto', fontSize:12 }}>
      {volumes.map(vol => (
        <div key={vol.id}>
          <div onClick={() => selectNode(vol.id, "vol", vol.name)} style={{ padding:'4px 8px', cursor:'pointer', background: currentSelect?.id===vol.id && currentSelect?.type==='vol' ? '#409eff' : 'transparent', color: currentSelect?.id===vol.id && currentSelect?.type==='vol' ? '#fff' : 'inherit', fontWeight:'bold' }}>
            📂 {vol.name}
          </div>
          <div style={{ marginLeft:16 }}>
            {vol.chapters.map((chap: any) => (
              <div key={chap.id} onClick={() => selectNode(chap.id, "chap", chap.name, chap.chapterNumber)} style={{ padding:'3px 8px', cursor:'pointer', background: currentSelect?.id===chap.id && currentSelect?.type==='chap' ? '#409eff' : 'transparent', color: currentSelect?.id===chap.id && currentSelect?.type==='chap' ? '#fff' : 'inherit' }}>
                📄 {chap.name}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div style={{ display:'grid', gridTemplateColumns:'300px 400px 1fr', gap:10, padding:10, height:'100vh', backgroundColor: theme==='dark' ? '#1a1a22' : '#f5f6f8', color: theme==='dark' ? '#e8e8e8' : '#222', fontSize:13 }}>
      {/* 左栏（不变） */}
      <div style={{ background: theme==='dark' ? '#25252d' : '#fff', borderRadius:8, padding:10, display:'flex', flexDirection:'column', gap:8, overflow:'hidden' }}>
        <div style={{ display:'flex', justifyContent:'space-between' }}>
          <span style={{ fontWeight:'bold' }}>小说卷章目录</span>
          <button onClick={() => { const t = theme==='dark'?'light':'dark'; setTheme(t); localStorage.setItem('novelTheme', t); }} style={{ padding:'2px 8px', fontSize:11, background:'#409eff', color:'#fff', border:'none', borderRadius:4, cursor:'pointer' }}>切换主题</button>
        </div>
        <div style={{ display:'flex', gap:4, flexWrap:'wrap' }}>
          <button onClick={addVolume} style={{ padding:'4px 8px', fontSize:11, background:'#67c23a', color:'#fff', border:'none', borderRadius:4, cursor:'pointer' }}>新增卷</button>
          <button onClick={addChapter} style={{ padding:'4px 8px', fontSize:11, background:'#e6a23c', color:'#fff', border:'none', borderRadius:4, cursor:'pointer' }}>新增章节</button>
          <button onClick={deleteNode} style={{ padding:'4px 8px', fontSize:11, background:'#f56c6c', color:'#fff', border:'none', borderRadius:4, cursor:'pointer' }}>删除</button>
          <button onClick={clearAll} style={{ padding:'4px 8px', fontSize:11, background:'#909399', color:'#fff', border:'none', borderRadius:4, cursor:'pointer' }}>清空</button>
          <input type="file" id="outlineFile" accept=".docx,.xlsx,.txt" style={{ display:'none' }} onChange={e => e.target.files?.[0] && handleOutlineImport(e.target.files[0])} />
          <button onClick={() => document.getElementById('outlineFile')?.click()} style={{ padding:'4px 8px', fontSize:11, background:'#409eff', color:'#fff', border:'none', borderRadius:4, cursor:'pointer' }}>导入大纲</button>
        </div>
        <TreeView />
        <div style={{ fontSize:11, fontWeight:'bold' }}>章节内容</div>
        <textarea value={novelContent} onChange={e => setNovelContent(e.target.value)} placeholder="章节内容" style={{ flex:1, minHeight:180, padding:6, fontSize:12, background: theme==='dark' ? '#1a1a22' : '#fff', border:`1px solid ${theme==='dark'?'#333':'#ddd'}`, borderRadius:4, resize:'none' }} />
        <div style={{ fontSize:11, color:'#999', textAlign:'right' }}>字数：{novelContent.length}</div>
      </div>
      
      {/* 中栏 */}
      <div style={{ background: theme==='dark' ? '#25252d' : '#fff', borderRadius:8, padding:10, display:'flex', flexDirection:'column', gap:8, overflow:'auto' }}>
        <div style={{ fontWeight:'bold', fontSize:13 }}>AI接口配置</div>
        <select value={aiConfig.platform} onChange={e => setAiConfig({...aiConfig, platform: e.target.value})} style={{ padding:4, fontSize:12, borderRadius:4, background: theme==='dark'?'#1a1a22':'#fff' }}>
          <option value="glm">智谱GLM</option>
        </select>
        <input placeholder="API Key" value={aiConfig.key} onChange={e => setAiConfig({...aiConfig, key: e.target.value})} style={{ padding:4, fontSize:12, borderRadius:4, background: theme==='dark'?'#1a1a22':'#fff' }} />
        <button onClick={saveConfig} style={{ padding:'4px', fontSize:12, background:'#409eff', color:'#fff', border:'none', borderRadius:4, cursor:'pointer' }}>保存配置</button>
        <div style={{ borderTop:`1px solid ${theme==='dark'?'#333':'#ddd'}`, margin:'4px 0' }} />
        
        <div style={{ fontWeight:'bold', fontSize:13 }}>写作设定</div>
        <textarea placeholder="本章大纲" value={outlineSetting} onChange={e => setOutlineSetting(e.target.value)} rows={2} style={{ padding:4, fontSize:12, borderRadius:4, background: theme==='dark'?'#1a1a22':'#fff' }} />
        <div style={{ display:'flex', gap:4, alignItems:'center' }}>
          <textarea placeholder="人物设定" value={roleSetting} onChange={e => setRoleSetting(e.target.value)} rows={3} style={{ flex:1, padding:4, fontSize:12, borderRadius:4, background: theme==='dark'?'#1a1a22':'#fff' }} />
          <button onClick={() => analyzeWithAI('characters')} disabled={isLoading} style={{ width:'80px', padding:'4px 0', fontSize:11, background:'#e6a23c', color:'#fff', border:'none', borderRadius:4, cursor:'pointer' }}>AI识别</button>
        </div>
        <div style={{ display:'flex', gap:4, alignItems:'center' }}>
          <textarea placeholder="世界观设定" value={worldSetting} onChange={e => setWorldSetting(e.target.value)} rows={2} style={{ flex:1, padding:4, fontSize:12, borderRadius:4, background: theme==='dark'?'#1a1a22':'#fff' }} />
          <button onClick={() => analyzeWithAI('world')} disabled={isLoading} style={{ width:'80px', padding:'4px 0', fontSize:11, background:'#e6a23c', color:'#fff', border:'none', borderRadius:4, cursor:'pointer' }}>AI识别</button>
        </div>
        <div style={{ display:'flex', gap:4, alignItems:'center' }}>
          <textarea placeholder="文风采样" value={styleSetting} onChange={e => setStyleSetting(e.target.value)} rows={2} style={{ flex:1, padding:4, fontSize:12, borderRadius:4, background: theme==='dark'?'#1a1a22':'#fff' }} />
          <button onClick={() => analyzeWithAI('style')} disabled={isLoading} style={{ width:'80px', padding:'4px 0', fontSize:11, background:'#e6a23c', color:'#fff', border:'none', borderRadius:4, cursor:'pointer' }}>AI识别</button>
        </div>
        <div style={{ borderTop:`1px solid ${theme==='dark'?'#333':'#ddd'}`, margin:'4px 0' }} />
        
        {/* 记忆库导入区域（新增模式选择和清空按钮） */}
        <div style={{ fontWeight:'bold', fontSize:13 }}>记忆库</div>
        <div style={{ display:'flex', gap:8, marginBottom:4 }}>
          <label style={{ display:'flex', alignItems:'center', gap:4, fontSize:12 }}>
            <input type="radio" name="importMode" checked={importMode === 'append'} onChange={() => setImportMode('append')} /> 新增模式
          </label>
          <label style={{ display:'flex', alignItems:'center', gap:4, fontSize:12 }}>
            <input type="radio" name="importMode" checked={importMode === 'replace'} onChange={() => setImportMode('replace')} /> 替换模式（清空旧库）
          </label>
        </div>
        <div style={{ display:'flex', gap:8 }}>
          <input type="file" id="memoryFiles" accept=".docx,.txt" multiple style={{ display:'none' }} onChange={e => e.target.files && handleMemoryImport(e.target.files)} />
          <button onClick={() => document.getElementById('memoryFiles')?.click()} style={{ flex:1, padding:'4px', fontSize:12, background:'#67c23a', color:'#fff', border:'none', borderRadius:4, cursor:'pointer' }}>📚 导入记忆库</button>
          <button onClick={clearMemoryLibrary} style={{ padding:'4px 8px', fontSize:12, background:'#f56c6c', color:'#fff', border:'none', borderRadius:4, cursor:'pointer' }}>🗑️ 清空记忆库</button>
        </div>
        <div style={{ fontSize:11, color:'#999', maxHeight:80, overflow:'auto' }}>
          {memoryFileList.map(f => <div key={f.name}>📄 {f.name} ({(f.size/1000).toFixed(1)}KB)</div>)}
          {memoryFileList.length === 0 && "暂无记忆库文件"}
        </div>
        
        {/* 记忆库摘要区域（不变） */}
        <div style={{ borderTop:`1px solid ${theme==='dark'?'#333':'#ddd'}`, margin:'4px 0' }} />
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
          <span style={{ fontWeight:'bold', fontSize:13 }}>📋 记忆库摘要</span>
          <button onClick={generateMemorySummary} disabled={isSummarizing} style={{ padding:'2px 8px', fontSize:11, background:'#e6a23c', color:'#fff', border:'none', borderRadius:4, cursor:'pointer' }}>{isSummarizing ? '生成中...' : '生成摘要'}</button>
        </div>
        <div style={{ position:'relative' }}>
          <textarea 
            value={memorySummary} 
            onChange={e => setMemorySummary(e.target.value)} 
            placeholder="点击「生成摘要」自动总结已写前文，也可手动编辑。AI续写时会参考此摘要。"
            rows={6} 
            style={{ width:'100%', padding:6, fontSize:12, background: theme==='dark'?'#1a1a22':'#fff', border:`1px solid ${theme==='dark'?'#555':'#ddd'}`, borderRadius:4, resize:'vertical' }}
          />
          {memorySummary && !editingSummary && (
            <button onClick={() => setEditingSummary(true)} style={{ position:'absolute', bottom:4, right:4, background:'#909399', color:'#fff', border:'none', borderRadius:4, fontSize:10, padding:'2px 6px', cursor:'pointer' }}>编辑</button>
          )}
          {editingSummary && (
            <div style={{ marginTop:4, display:'flex', gap:4, justifyContent:'flex-end' }}>
              <button onClick={saveSummaryEdit} style={{ padding:'2px 8px', fontSize:11, background:'#67c23a', color:'#fff', border:'none', borderRadius:4, cursor:'pointer' }}>保存</button>
              <button onClick={() => { setEditingSummary(false); loadMemorySummary().then(s => setMemorySummary(s)); }} style={{ padding:'2px 8px', fontSize:11, background:'#909399', color:'#fff', border:'none', borderRadius:4, cursor:'pointer' }}>取消</button>
            </div>
          )}
        </div>
        <div style={{ fontSize:10, color:'#aaa' }}>摘要将作为 AI 续写的前情参考，可随时编辑更新。</div>
      </div>
      
      {/* 右栏（不变） */}
      <div style={{ background: theme==='dark' ? '#25252d' : '#fff', borderRadius:8, padding:10, display:'flex', flexDirection:'column', gap:8, overflow:'auto' }}>
        <div style={{ display:'flex', justifyContent:'space-between' }}>
          <div style={{ display:'flex', gap:8, alignItems:'center' }}>
            <span style={{ fontWeight:'bold' }}>AI生成</span>
            <select onChange={e => setCurrentWordLimit(parseInt(e.target.value))} style={{ padding:2, fontSize:11, borderRadius:4, background: theme==='dark'?'#1a1a22':'#fff' }}>
              <option value="500">500字</option><option value="800">800字</option><option value="1000">1000字</option>
              <option value="1500">1500字</option><option value="2000" selected>2000字</option><option value="2500">2500字</option>
              <option value="3000">3000字</option><option value="3500">3500字</option><option value="4000">4000字</option><option value="5000">5000字</option>
            </select>
          </div>
        </div>
        <textarea value={aiResult} onChange={e => setAiResult(e.target.value)} placeholder="AI生成结果" style={{ height:200, padding:6, fontSize:12, background: theme==='dark'?'#1a1a22':'#f5f6f8', border:`1px solid ${theme==='dark'?'#333':'#ddd'}`, borderRadius:4, resize:'none' }} />
        <button onClick={generateContent} disabled={isLoading} style={{ padding:'6px', fontSize:12, background:'#409eff', color:'#fff', border:'none', borderRadius:4, cursor:'pointer' }}>{isLoading ? '生成中...' : '🚀 生成内容'}</button>
        <div style={{ borderTop:`1px solid ${theme==='dark'?'#333':'#ddd'}`, margin:'4px 0' }} />
        
        <div style={{ fontWeight:'bold' }}>AI对话</div>
        <div style={{ height:150, overflowY:'auto', padding:6, fontSize:12, background: theme==='dark'?'#1a1a22':'#f5f6f8', borderRadius:4 }}>
          {chatHistory.map((item, idx) => (
            <div key={idx} style={{ padding:4, margin:'2px 0', background: item.type==='user' ? '#409eff' : (theme==='dark'?'#25252d':'#e8e8e8'), color: item.type==='user'?'#fff':'inherit', borderRadius:4, fontSize:11 }}>
              <strong>{item.type==='user'?'我':'AI'}：</strong>{item.content}
            </div>
          ))}
        </div>
        <div style={{ display:'flex', gap:4 }}>
          <input value={chatInput} onChange={e => setChatInput(e.target.value)} onKeyDown={e => e.key==='Enter' && sendChat()} placeholder="输入问题..." style={{ flex:1, padding:4, fontSize:12, borderRadius:4, background: theme==='dark'?'#1a1a22':'#fff' }} />
          <button onClick={sendChat} style={{ padding:'4px 8px', fontSize:11, background:'#409eff', color:'#fff', border:'none', borderRadius:4, cursor:'pointer' }}>发送</button>
          <button onClick={clearChat} style={{ padding:'4px 8px', fontSize:11, background:'#f56c6c', color:'#fff', border:'none', borderRadius:4, cursor:'pointer' }}>清空</button>
        </div>
        <div style={{ borderTop:`1px solid ${theme==='dark'?'#333':'#ddd'}`, margin:'4px 0' }} />
        
        <div style={{ fontWeight:'bold' }}>写作工具箱</div>
        <div style={{ display:'flex', gap:4, flexWrap:'wrap' }}>
          <button onClick={() => setToolInput("请提供情绪描写的素材")} style={{ padding:'3px 8px', fontSize:11, background:'#909399', color:'#fff', border:'none', borderRadius:4, cursor:'pointer' }}>情绪素材</button>
          <button onClick={() => setToolInput("请提供修辞描写示例")} style={{ padding:'3px 8px', fontSize:11, background:'#909399', color:'#fff', border:'none', borderRadius:4, cursor:'pointer' }}>修辞描写</button>
          <button onClick={() => setToolInput("请提供场景描写素材")} style={{ padding:'3px 8px', fontSize:11, background:'#909399', color:'#fff', border:'none', borderRadius:4, cursor:'pointer' }}>场景描写</button>
          <button onClick={() => setToolInput("请提供诗词典故素材")} style={{ padding:'3px 8px', fontSize:11, background:'#909399', color:'#fff', border:'none', borderRadius:4, cursor:'pointer' }}>诗词典故</button>
        </div>
        <div style={{ height:150, overflowY:'auto', padding:6, fontSize:12, background: theme==='dark'?'#1a1a22':'#f5f6f8', borderRadius:4 }}>
          {toolMessages.map((msg, idx) => (
            <div key={idx} style={{ padding:4, margin:'2px 0', background: msg.role==='user' ? '#67c23a' : (theme==='dark'?'#25252d':'#e8e8e8'), color: msg.role==='user'?'#fff':'inherit', borderRadius:4, fontSize:11 }}>
              <strong>{msg.role==='user'?'我':'助手'}：</strong>{msg.content}
            </div>
          ))}
        </div>
        <div style={{ display:'flex', gap:4 }}>
          <input value={toolInput} onChange={e => setToolInput(e.target.value)} onKeyDown={e => e.key==='Enter' && sendToolMessage()} placeholder="自定义提问..." style={{ flex:1, padding:4, fontSize:12, borderRadius:4, background: theme==='dark'?'#1a1a22':'#fff' }} />
          <button onClick={sendToolMessage} disabled={isToolLoading} style={{ padding:'4px 8px', fontSize:11, background:'#67c23a', color:'#fff', border:'none', borderRadius:4, cursor:'pointer' }}>查询</button>
          <button onClick={clearToolMessages} style={{ padding:'4px 8px', fontSize:11, background:'#909399', color:'#fff', border:'none', borderRadius:4, cursor:'pointer' }}>清空</button>
        </div>
      </div>
    </div>
  );
}