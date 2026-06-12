'use client';

import { useState, useEffect, useRef } from 'react';

export default function Home() {
  // ===================== 状态管理 =====================
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [volumes, setVolumes] = useState<any[]>([]);
  const [currentSelect, setCurrentSelect] = useState<{ id: number; type: string; name?: string } | null>(null);
  const [importedTextData, setImportedTextData] = useState<Record<string, string>>({});
  const [memoryData, setMemoryData] = useState<{ files: any[]; content: string }>({ files: [], content: "" });
  const [aiConfig, setAiConfig] = useState({ platform: "qianwen", key: "", url: "", model: "" });
  const [chatHistory, setChatHistory] = useState<{ type: string; content: string }[]>([]);
  const [currentWordLimit, setCurrentWordLimit] = useState(0);
  const [novelContent, setNovelContent] = useState("");
  const [aiResult, setAiResult] = useState("");
  const [toolResult, setToolResult] = useState("");
  const [chatInput, setChatInput] = useState("");

  // ===================== 加载本地数据 =====================
  useEffect(() => {
    // 主题
    const savedTheme = localStorage.getItem('novelTheme') as 'light' | 'dark' || 'light';
    setTheme(savedTheme);
    
    // 小说数据
    const savedNovel = localStorage.getItem('novelFullData');
    if (savedNovel) {
      const data = JSON.parse(savedNovel);
      setVolumes(data.volumes || []);
      setCurrentSelect(data.currentSelect || null);
    }
    
    // 导入正文
    const savedImport = localStorage.getItem('importedTextData');
    if (savedImport) setImportedTextData(JSON.parse(savedImport));
    
    // 记忆库
    const savedMemory = localStorage.getItem('memoryData');
    if (savedMemory) setMemoryData(JSON.parse(savedMemory));
    
    // AI配置
    const savedConfig = localStorage.getItem('aiConfigData');
    if (savedConfig) setAiConfig(JSON.parse(savedConfig));
    
    // 对话历史
    const savedChat = localStorage.getItem('chatHistory');
    if (savedChat) setChatHistory(JSON.parse(savedChat));
  }, []);

  // 保存数据
  useEffect(() => {
    localStorage.setItem('novelFullData', JSON.stringify({ volumes, currentSelect }));
  }, [volumes, currentSelect]);

  useEffect(() => {
    localStorage.setItem('importedTextData', JSON.stringify(importedTextData));
  }, [importedTextData]);

  useEffect(() => {
    localStorage.setItem('memoryData', JSON.stringify(memoryData));
  }, [memoryData]);

  useEffect(() => {
    localStorage.setItem('aiConfigData', JSON.stringify(aiConfig));
  }, [aiConfig]);

  useEffect(() => {
    localStorage.setItem('chatHistory', JSON.stringify(chatHistory));
  }, [chatHistory]);

  // ===================== 辅助函数 =====================
  const showMsg = (text: string) => {
    alert(text);
  };

  const cleanText = (str: string) => {
    return str.replace(/[\x00-\x1F\x7F]/g, "").trim();
  };

  // ===================== 章节匹配 =====================
  const matchChapterContent = (nodeId: number, nodeName: string) => {
    let content = "";
    if (importedTextData[nodeId]) {
      content += `【章节绑定正文】\n${importedTextData[nodeId]}\n\n`;
    }
    if (memoryData.content) {
      const keywords = nodeName.split(/[第章节\s、，。]/).filter(k => k.length > 1);
      for (const word of keywords) {
        const idx = memoryData.content.indexOf(word);
        if (idx > -1) {
          const start = Math.max(0, idx - 100);
          const end = Math.min(memoryData.content.length, idx + 300);
          content += `【记忆库匹配】\n${memoryData.content.slice(start, end)}\n\n`;
          break;
        }
      }
    }
    return content || "暂无匹配内容";
  };

  // ===================== 选中节点 =====================
  const selectNode = (id: number, type: string, name: string = "") => {
    setCurrentSelect({ id, type, name });
    
    if (type === "chap") {
      const matched = matchChapterContent(id, name);
      setNovelContent(matched);
    } else {
      setNovelContent("");
    }
  };

  // ===================== 新增卷 =====================
  const addVolume = () => {
    const name = prompt("请输入卷名称：");
    if (name && name.trim()) {
      const newVol = { id: Date.now(), name: name.trim(), chapters: [] };
      setVolumes([...volumes, newVol]);
      showMsg(`新增卷【${name}】成功`);
    }
  };

  // ===================== 新增章节 =====================
  const addChapter = () => {
    if (!currentSelect || currentSelect.type !== "vol") {
      alert("请先选中一个卷（左侧点击卷名称）");
      return;
    }
    
    const name = prompt("请输入章节名称：");
    if (name && name.trim()) {
      const newChapter = { id: Date.now(), name: name.trim() };
      const newVolumes = volumes.map(vol => {
        if (vol.id === currentSelect.id) {
          return { ...vol, chapters: [...vol.chapters, newChapter] };
        }
        return vol;
      });
      setVolumes(newVolumes);
      showMsg(`新增章节【${name}】成功`);
    }
  };

  // ===================== 删除选中 =====================
  const deleteNode = () => {
    if (!currentSelect) {
      alert("请先选中要删除的卷或章节");
      return;
    }
    
    if (currentSelect.type === "vol") {
      setVolumes(volumes.filter(v => v.id !== currentSelect.id));
      setCurrentSelect(null);
      setNovelContent("");
      showMsg("删除卷成功");
    } else {
      const newVolumes = volumes.map(vol => ({
        ...vol,
        chapters: vol.chapters.filter((c: any) => c.id !== currentSelect?.id)
      }));
      setVolumes(newVolumes);
      setCurrentSelect(null);
      setNovelContent("");
      showMsg("删除章节成功");
    }
  };

  // ===================== 清空所有卷章 =====================
  const clearAll = () => {
    if (confirm("确定要清空所有卷和章节吗？")) {
      setVolumes([]);
      setCurrentSelect(null);
      setNovelContent("");
      showMsg("已清空所有卷章");
    }
  };

  // ===================== 渲染目录树 =====================
  const TreeView = () => {
    return (
      <div style={{ flex: 1, overflowY: 'auto' }}>
        {volumes.map(vol => (
          <div key={vol.id}>
            <div
              onClick={() => selectNode(vol.id, "vol", vol.name)}
              style={{
                padding: '8px 12px',
                margin: '2px 0',
                borderRadius: '4px',
                cursor: 'pointer',
                background: currentSelect?.id === vol.id && currentSelect?.type === 'vol' ? '#409eff' : 'transparent',
                color: currentSelect?.id === vol.id && currentSelect?.type === 'vol' ? '#fff' : 'inherit',
                fontWeight: 'bold'
              }}
            >
              📂 {vol.name}
            </div>
            <div style={{ marginLeft: '20px' }}>
              {vol.chapters.map((chap: any) => (
                <div
                  key={chap.id}
                  onClick={() => selectNode(chap.id, "chap", chap.name)}
                  style={{
                    padding: '6px 12px',
                    margin: '2px 0',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    background: currentSelect?.id === chap.id && currentSelect?.type === 'chap' ? '#409eff' : 'transparent',
                    color: currentSelect?.id === chap.id && currentSelect?.type === 'chap' ? '#fff' : 'inherit'
                  }}
                >
                  📄 {chap.name}
                </div>
              ))}
            </div>
          </div>
        ))}
        {volumes.length === 0 && (
          <div style={{ padding: '12px', color: '#999', textAlign: 'center' }}>
            暂无卷章，点击上方按钮新增
          </div>
        )}
      </div>
    );
  };

  // ===================== 发送对话 =====================
  const sendChat = () => {
    if (!chatInput.trim()) return;
    const userMsg = chatInput.trim();
    setChatHistory(prev => [...prev, { type: 'user', content: userMsg }]);
    setChatInput("");
    
    setTimeout(() => {
      const reply = `【模拟回复】收到你的问题："${userMsg}"\n\n这是模拟的AI回复。要接入真实AI，请配置API Key并完善后端路由。`;
      setChatHistory(prev => [...prev, { type: 'ai', content: reply }]);
    }, 500);
  };

  // ===================== 生成内容 =====================
  const generateContent = () => {
    if (!aiConfig.key || !aiConfig.url) {
      alert("请先填写 AI 接口配置（API Key、地址、模型名称）并保存");
      return;
    }
    
    setAiResult(`【AI生成内容】\n\n基于当前章节内容：\n${novelContent.slice(0, 300)}${novelContent.length > 300 ? '...' : ''}\n\n${currentWordLimit > 0 ? `（字数限制：${currentWordLimit}字）\n` : ''}\n这是模拟的AI生成结果。接入真实AI后，这里会显示真正的写作内容。`);
  };

  // ===================== 渲染界面 =====================
  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: '300px 420px 1fr',
      gap: '12px',
      padding: '12px',
      height: '100vh',
      backgroundColor: theme === 'dark' ? '#1a1a22' : '#f5f6f8',
      color: theme === 'dark' ? '#e8e8e8' : '#222222'
    }}>
      {/* 左栏 */}
      <div style={{
        background: theme === 'dark' ? '#25252d' : '#ffffff',
        borderRadius: '8px',
        padding: '12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        overflow: 'hidden',
        boxShadow: '0 2px 10px rgba(0,0,0,0.08)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '8px', borderBottom: `1px solid ${theme === 'dark' ? '#333' : '#e0e0e0'}` }}>
          <span style={{ fontSize: '16px', fontWeight: 'bold' }}>小说卷章目录</span>
          <button onClick={() => {
            const newTheme = theme === 'dark' ? 'light' : 'dark';
            setTheme(newTheme);
            localStorage.setItem('novelTheme', newTheme);
          }} style={{ padding: '4px 12px', background: '#409eff', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>切换主题</button>
        </div>
        
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          <button onClick={addVolume} style={{ padding: '6px 12px', background: '#67c23a', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>新增卷</button>
          <button onClick={addChapter} style={{ padding: '6px 12px', background: '#e6a23c', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>新增章节</button>
          <button onClick={deleteNode} style={{ padding: '6px 12px', background: '#f56c6c', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>删除选中</button>
          <button onClick={clearAll} style={{ padding: '6px 12px', background: '#909399', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>清空目录</button>
        </div>
        
        <TreeView />
        
        <div style={{ margin: '8px 0', borderTop: `1px dashed ${theme === 'dark' ? '#333' : '#e0e0e0'}` }}></div>
        
        <div style={{ fontSize: '14px', fontWeight: 'bold' }}>章节内容</div>
        <textarea
          value={novelContent}
          onChange={(e) => setNovelContent(e.target.value)}
          style={{
            flex: 1,
            minHeight: '200px',
            padding: '8px',
            border: `1px solid ${theme === 'dark' ? '#333' : '#e0e0e0'}`,
            borderRadius: '4px',
            background: theme === 'dark' ? '#1a1a22' : '#fff',
            color: theme === 'dark' ? '#e8e8e8' : '#222',
            resize: 'none',
            fontSize: '14px'
          }}
          placeholder="点击左侧章节开始编辑..."
        />
        <div style={{ fontSize: '12px', color: '#999', textAlign: 'right' }}>字数：{novelContent.length}</div>
      </div>

      {/* 中栏 */}
      <div style={{
        background: theme === 'dark' ? '#25252d' : '#ffffff',
        borderRadius: '8px',
        padding: '12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        overflow: 'auto',
        boxShadow: '0 2px 10px rgba(0,0,0,0.08)'
      }}>
        <div style={{ fontSize: '16px', fontWeight: 'bold', paddingBottom: '8px', borderBottom: `1px solid ${theme === 'dark' ? '#333' : '#e0e0e0'}` }}>AI接口配置</div>
        
        <select value={aiConfig.platform} onChange={(e) => setAiConfig({ ...aiConfig, platform: e.target.value })} style={{ padding: '6px 8px', borderRadius: '4px', border: `1px solid ${theme === 'dark' ? '#333' : '#e0e0e0'}`, background: theme === 'dark' ? '#1a1a22' : '#fff' }}>
          <option value="qianwen">通义千问</option>
          <option value="glm">智谱GLM</option>
          <option value="deepseek">DeepSeek</option>
        </select>
        <input placeholder="API Key" value={aiConfig.key} onChange={(e) => setAiConfig({ ...aiConfig, key: e.target.value })} style={{ padding: '6px 8px', borderRadius: '4px', border: `1px solid ${theme === 'dark' ? '#333' : '#e0e0e0'}`, background: theme === 'dark' ? '#1a1a22' : '#fff' }} />
        <input placeholder="接口地址" value={aiConfig.url} onChange={(e) => setAiConfig({ ...aiConfig, url: e.target.value })} style={{ padding: '6px 8px', borderRadius: '4px', border: `1px solid ${theme === 'dark' ? '#333' : '#e0e0e0'}`, background: theme === 'dark' ? '#1a1a22' : '#fff' }} />
        <input placeholder="模型名称" value={aiConfig.model} onChange={(e) => setAiConfig({ ...aiConfig, model: e.target.value })} style={{ padding: '6px 8px', borderRadius: '4px', border: `1px solid ${theme === 'dark' ? '#333' : '#e0e0e0'}`, background: theme === 'dark' ? '#1a1a22' : '#fff' }} />
        <button onClick={() => { localStorage.setItem('aiConfigData', JSON.stringify(aiConfig)); showMsg("配置已保存"); }} style={{ padding: '6px 12px', background: '#409eff', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>保存配置</button>
        
        <div style={{ margin: '8px 0', borderTop: `1px dashed ${theme === 'dark' ? '#333' : '#e0e0e0'}` }}></div>
        
        <div style={{ fontSize: '16px', fontWeight: 'bold', paddingBottom: '8px', borderBottom: `1px solid ${theme === 'dark' ? '#333' : '#e0e0e0'}` }}>写作设定</div>
        <textarea placeholder="本章大纲" rows={3} style={{ padding: '6px 8px', borderRadius: '4px', border: `1px solid ${theme === 'dark' ? '#333' : '#e0e0e0'}`, background: theme === 'dark' ? '#1a1a22' : '#fff' }}></textarea>
        <textarea placeholder="人物设定" rows={3} style={{ padding: '6px 8px', borderRadius: '4px', border: `1px solid ${theme === 'dark' ? '#333' : '#e0e0e0'}`, background: theme === 'dark' ? '#1a1a22' : '#fff' }}></textarea>
        <textarea placeholder="世界观设定" rows={3} style={{ padding: '6px 8px', borderRadius: '4px', border: `1px solid ${theme === 'dark' ? '#333' : '#e0e0e0'}`, background: theme === 'dark' ? '#1a1a22' : '#fff' }}></textarea>
        <textarea placeholder="文风采样" rows={3} style={{ padding: '6px 8px', borderRadius: '4px', border: `1px solid ${theme === 'dark' ? '#333' : '#e0e0e0'}`, background: theme === 'dark' ? '#1a1a22' : '#fff' }}></textarea>
        
        <div style={{ margin: '8px 0', borderTop: `1px dashed ${theme === 'dark' ? '#333' : '#e0e0e0'}` }}></div>
        
        <div style={{ fontSize: '16px', fontWeight: 'bold', paddingBottom: '8px', borderBottom: `1px solid ${theme === 'dark' ? '#333' : '#e0e0e0'}` }}>记忆库管理</div>
        <div style={{ fontSize: '12px', color: '#999' }}>记忆库文件：{memoryData.files.length > 0 ? `${memoryData.files.length} 个文件已导入` : '未导入'}</div>
      </div>

      {/* 右栏 */}
      <div style={{
        background: theme === 'dark' ? '#25252d' : '#ffffff',
        borderRadius: '8px',
        padding: '12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        overflow: 'auto',
        boxShadow: '0 2px 10px rgba(0,0,0,0.08)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '8px', borderBottom: `1px solid ${theme === 'dark' ? '#333' : '#e0e0e0'}` }}>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <span style={{ fontWeight: 'bold' }}>AI生成</span>
            <select 
  onChange={(e) => setCurrentWordLimit(parseInt(e.target.value))} 
  style={{ 
    padding: '4px 8px', 
    borderRadius: '4px',
    backgroundColor: theme === 'dark' ? '#1a1a22' : '#fff',
    color: theme === 'dark' ? '#e8e8e8' : '#222',
    border: `1px solid ${theme === 'dark' ? '#333' : '#e0e0e0'}`
  }}
>
  <option value="0">不限字数</option>
  <option value="500">500字</option>
  <option value="800">800字</option>
  <option value="1000">1000字</option>
  <option value="1500">1500字</option>
  <option value="2000">2000字</option>
  <option value="2500">2500字</option>
  <option value="3000">3000字</option>
  <option value="3500">3500字</option>
  <option value="4000">4000字</option>
  <option value="5000">5000字</option>
</select>
          </div>
        </div>
        
        <textarea
          value={aiResult}
          onChange={(e) => setAiResult(e.target.value)}
          placeholder="AI生成结果将显示在这里"
          style={{
            height: '150px',
            padding: '8px',
            border: `1px solid ${theme === 'dark' ? '#333' : '#e0e0e0'}`,
            borderRadius: '4px',
            background: theme === 'dark' ? '#1a1a22' : '#f5f6f8',
            color: theme === 'dark' ? '#e8e8e8' : '#222',
            resize: 'none',
            fontSize: '14px'
          }}
        />
        
        <button onClick={generateContent} style={{ padding: '8px', background: '#409eff', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '14px' }}>
          🚀 生成内容
        </button>
        
        <div style={{ margin: '8px 0', borderTop: `1px dashed ${theme === 'dark' ? '#333' : '#e0e0e0'}` }}></div>
        
        <div style={{ fontWeight: 'bold' }}>AI对话</div>
        <div style={{
          height: '150px',
          overflowY: 'auto',
          padding: '8px',
          border: `1px solid ${theme === 'dark' ? '#333' : '#e0e0e0'}`,
          borderRadius: '4px',
          background: theme === 'dark' ? '#1a1a22' : '#f5f6f8'
        }}>
          {chatHistory.map((item, idx) => (
            <div key={idx} style={{
              padding: '6px',
              margin: '4px 0',
              borderRadius: '4px',
              background: item.type === 'user' ? '#409eff' : theme === 'dark' ? '#25252d' : '#e8e8e8',
              color: item.type === 'user' ? '#fff' : 'inherit'
            }}>
              <strong>{item.type === 'user' ? '我' : 'AI'}：</strong>{item.content}
            </div>
          ))}
          {chatHistory.length === 0 && (
            <div style={{ textAlign: 'center', color: '#999', padding: '20px' }}>暂无对话记录</div>
          )}
        </div>
        
        <div style={{ display: 'flex', gap: '6px' }}>
          <input
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && sendChat()}
            placeholder="输入修改需求..."
            style={{
              flex: 1,
              padding: '6px 8px',
              borderRadius: '4px',
              border: `1px solid ${theme === 'dark' ? '#333' : '#e0e0e0'}`,
              background: theme === 'dark' ? '#1a1a22' : '#fff',
              color: theme === 'dark' ? '#e8e8e8' : '#222'
            }}
          />
          <button onClick={sendChat} style={{ padding: '6px 12px', background: '#409eff', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>发送</button>
          <button onClick={() => { setChatHistory([]); showMsg("已清空对话"); }} style={{ padding: '6px 12px', background: '#f56c6c', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>清空</button>
        </div>
        
        <div style={{ margin: '8px 0', borderTop: `1px dashed ${theme === 'dark' ? '#333' : '#e0e0e0'}` }}></div>
        
        <div style={{ fontWeight: 'bold' }}>写作工具箱</div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {['情绪素材', '修辞描写', '场景描写', '诗词典故'].map(type => (
            <button
              key={type}
              onClick={() => setToolResult(`【${type}】\n\n示例内容：这里会显示${type}的写作参考...\n\n（接入真实AI后，会根据你的小说内容生成定制化素材）`)}
              style={{ padding: '6px 12px', background: '#909399', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
            >
              {type}
            </button>
          ))}
        </div>
        <textarea
          value={toolResult}
          onChange={(e) => setToolResult(e.target.value)}
          placeholder="点击上方按钮获取写作素材"
          style={{
            height: '100px',
            padding: '8px',
            border: `1px solid ${theme === 'dark' ? '#333' : '#e0e0e0'}`,
            borderRadius: '4px',
            background: theme === 'dark' ? '#1a1a22' : '#f5f6f8',
            color: theme === 'dark' ? '#e8e8e8' : '#222',
            resize: 'none',
            fontSize: '14px'
          }}
        />
      </div>
    </div>
  );
}