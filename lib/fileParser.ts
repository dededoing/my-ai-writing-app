import mammoth from 'mammoth';
import * as XLSX from 'xlsx';

export async function parseDocx(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  return result.value;
}

export async function parseTxt(file: File): Promise<string> {
  return await file.text();
}

// 智能解析Excel：自动识别章节号、标题、大纲所在列
export async function parseExcelOutline(file: File): Promise<{ chapters: { number: number; title: string; outline: string }[] }> {
  const arrayBuffer = await file.arrayBuffer();
  const workbook = XLSX.read(arrayBuffer);
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const data = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" }) as any[][];
  
  if (!data || data.length < 2) return { chapters: [] };
  
  // 寻找表头行（第一行非空且包含“章节”或“标题”等关键字）
  let headerRowIndex = -1;
  let colIndexes = { num: -1, title: -1, outline: -1 };
  
  for (let i = 0; i < Math.min(5, data.length); i++) {
    const row = data[i];
    if (!row) continue;
    const rowStr = row.join(' ').toLowerCase();
    if (rowStr.includes('章节') || rowStr.includes('标题') || rowStr.includes('大纲') || rowStr.includes('情节')) {
      headerRowIndex = i;
      for (let j = 0; j < row.length; j++) {
        const cell = (row[j] || '').toString().toLowerCase();
        if (cell.includes('章节') || cell.includes('编号') || cell === '章') colIndexes.num = j;
        if (cell.includes('标题') || cell.includes('名称')) colIndexes.title = j;
        if (cell.includes('大纲') || cell.includes('情节') || cell.includes('内容')) colIndexes.outline = j;
      }
      break;
    }
  }
  
  // 如果没找到表头，假设第一行是表头，且列顺序为：编号、标题、大纲
  if (headerRowIndex === -1) {
    headerRowIndex = 0;
    colIndexes = { num: 0, title: 1, outline: 2 };
  }
  
  const chapters: { number: number; title: string; outline: string }[] = [];
  for (let i = headerRowIndex + 1; i < data.length; i++) {
    const row = data[i];
    if (!row || row.every(cell => !cell || cell.toString().trim() === '')) continue;
    
    let num: number | undefined;
    let title = '';
    let outline = '';
    
    if (colIndexes.num !== -1 && row[colIndexes.num]) {
      const numVal = row[colIndexes.num].toString().trim();
      const parsed = parseInt(numVal);
      if (!isNaN(parsed)) num = parsed;
    }
    if (colIndexes.title !== -1 && row[colIndexes.title]) title = row[colIndexes.title].toString().trim();
    if (colIndexes.outline !== -1 && row[colIndexes.outline]) outline = row[colIndexes.outline].toString().trim();
    
    // 如果没有找到数字，尝试从标题开头提取
    if (num === undefined && title) {
      const match = title.match(/^(\d+)/);
      if (match) num = parseInt(match[1]);
    }
    
    if (num !== undefined) {
      chapters.push({ number: num, title, outline });
    }
  }
  
  // 按章节号排序
  chapters.sort((a, b) => a.number - b.number);
  return { chapters };
}

// 将数字转换为中文（1->一， 10->十， 14->十四， 23->二十三， 100->一百）
export function numberToChinese(num: number): string {
  const chineseNums = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  if (num <= 10) return num === 10 ? '十' : chineseNums[num];
  if (num < 20) return '十' + (num % 10 !== 0 ? chineseNums[num % 10] : '');
  if (num < 100) {
    const tens = Math.floor(num / 10);
    const ones = num % 10;
    return chineseNums[tens] + '十' + (ones !== 0 ? chineseNums[ones] : '');
  }
  return num.toString(); // 超过100简化处理
}