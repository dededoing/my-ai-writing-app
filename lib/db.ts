import Dexie, { Table } from 'dexie';

// ========== 数据类型定义 ==========
export interface Volume {
  id: number;
  name: string;
  chapters: Chapter[];
}

export interface Chapter {
  id: number;
  name: string;
  chapterNumber?: number;   // 章节编号（从大纲导入时获取）
  outline?: string;          // 大纲内容
}

export interface ChapterContent {
  id: number;          // 对应 chapter.id
  content: string;
  updatedAt: number;
}

export interface MemoryFile {
  name: string;
  content: string;
  size: number;
  uploadedAt: number;
}

export interface AiConfig {
  id: number;          // 固定为1
  platform: string;
  key: string;
  url: string;
  model: string;
}

export interface ChatMessage {
  id?: number;
  type: 'user' | 'ai';
  content: string;
  timestamp: number;
}

export interface ChapterOutline {
  chapterNumber: number;   // 数字编号，如 28
  outline: string;         // 大纲内容
}

export interface WrittenChapterMeta {
  chapterNumber: number;   // 数字编号
  title: string;           // 章节标题（不含编号）
  content: string;         // 正文（可选）
}

// ========== 数据库类 ==========
class NovelDatabase extends Dexie {
  volumes!: Table<Volume, number>;
  chapterContents!: Table<ChapterContent, number>;
  memoryFiles!: Table<MemoryFile, number>;
  aiConfig!: Table<AiConfig, number>;
  chatHistory!: Table<ChatMessage, number>;
  chapterOutlines!: Table<ChapterOutline, number>;
  writtenChapterMetas!: Table<WrittenChapterMeta, number>;
  memorySummary!: Table<{ id: number; summary: string }, number>;

  constructor() {
    super('NovelDatabase');
    
    // 版本1：初始表结构
    this.version(1).stores({
      volumes: 'id',
      chapterContents: 'id, updatedAt',
      memoryFiles: 'id++, name',
      aiConfig: 'id',
      chatHistory: 'id++, timestamp',
    });
    
    // 版本2：增加章节大纲和已写章节元数据
    this.version(2).stores({
      volumes: 'id',
      chapterContents: 'id, updatedAt',
      memoryFiles: 'id++, name',
      aiConfig: 'id',
      chatHistory: 'id++, timestamp',
      chapterOutlines: 'chapterNumber',
      writtenChapterMetas: 'chapterNumber',
    });
    
    // 版本3：增加记忆库摘要
    this.version(3).stores({
      volumes: 'id',
      chapterContents: 'id, updatedAt',
      memoryFiles: 'id++, name',
      aiConfig: 'id',
      chatHistory: 'id++, timestamp',
      chapterOutlines: 'chapterNumber',
      writtenChapterMetas: 'chapterNumber',
      memorySummary: 'id',
    });
  }
}

export const db = new NovelDatabase();

// ========== 卷章操作 ==========
export async function saveVolumes(volumes: Volume[]) {
  await db.volumes.clear();
  if (volumes.length) await db.volumes.bulkAdd(volumes);
}

export async function loadVolumes(): Promise<Volume[]> {
  return await db.volumes.toArray();
}

// ========== 章节内容操作 ==========
export async function saveChapterContent(chapterId: number, content: string) {
  await db.chapterContents.put({ id: chapterId, content, updatedAt: Date.now() });
}

export async function loadChapterContent(chapterId: number): Promise<string> {
  const record = await db.chapterContents.get(chapterId);
  return record?.content || '';
}

export async function loadAllChapterContents(): Promise<Map<number, string>> {
  const records = await db.chapterContents.toArray();
  const map = new Map<number, string>();
  records.forEach(r => map.set(r.id, r.content));
  return map;
}

// ========== 记忆库操作 ==========
export async function saveMemoryFiles(files: MemoryFile[]) {
  await db.memoryFiles.clear();
  if (files.length) await db.memoryFiles.bulkAdd(files);
}

export async function loadMemoryFiles(): Promise<MemoryFile[]> {
  return await db.memoryFiles.toArray();
}

export async function getMemoryContent(): Promise<string> {
  const files = await db.memoryFiles.toArray();
  return files.map(f => `【${f.name}】\n${f.content}`).join('\n\n');
}

// 辅助：保存记忆库纯文本到 localStorage（兼容旧逻辑）
export async function saveMemoryContent(content: string) {
  localStorage.setItem('memoryContent', content);
}

// ========== AI配置操作 ==========
export async function saveAiConfig(config: AiConfig) {
  config.id = 1;
  await db.aiConfig.put(config);
}

export async function loadAiConfig(): Promise<AiConfig | null> {
  return (await db.aiConfig.get(1)) || null;
}

// ========== 对话历史操作 ==========
export async function saveChatMessage(message: Omit<ChatMessage, 'id' | 'timestamp'>) {
  await db.chatHistory.add({ ...message, timestamp: Date.now() });
}

export async function loadChatHistory(): Promise<ChatMessage[]> {
  return await db.chatHistory.orderBy('timestamp').toArray();
}

export async function clearChatHistory() {
  await db.chatHistory.clear();
}

// ========== 章节大纲操作 ==========
export async function saveChapterOutline(chapterNumber: number, outline: string) {
  await db.chapterOutlines.put({ chapterNumber, outline });
}

export async function loadChapterOutline(chapterNumber: number): Promise<string> {
  const record = await db.chapterOutlines.get(chapterNumber);
  return record?.outline || '';
}

export async function saveAllOutlines(outlines: Map<number, string>) {
  await db.chapterOutlines.clear();
  for (const [num, outline] of outlines) {
    await db.chapterOutlines.add({ chapterNumber: num, outline });
  }
}

// ========== 已写章节元数据操作 ==========
export async function saveWrittenChapterMeta(meta: WrittenChapterMeta) {
  await db.writtenChapterMetas.put(meta);
}

export async function loadWrittenChapterMeta(chapterNumber: number): Promise<WrittenChapterMeta | undefined> {
  return await db.writtenChapterMetas.get(chapterNumber);
}

export async function getAllWrittenChapterMetas(): Promise<WrittenChapterMeta[]> {
  return await db.writtenChapterMetas.toArray();
}

export async function clearWrittenChapterMetas() {
  await db.writtenChapterMetas.clear();
}

// ========== 记忆库摘要操作 ==========
export async function saveMemorySummary(summary: string) {
  await db.memorySummary.put({ id: 1, summary });
}

export async function loadMemorySummary(): Promise<string> {
  const record = await db.memorySummary.get(1);
  return record?.summary || '';
}