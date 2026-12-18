import React, { useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor, type Extensions, type JSONContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import Placeholder from '@tiptap/extension-placeholder';

interface RichTextEditorProps {
  value: Record<string, unknown> | null;
  onChange: (json: Record<string, unknown>) => void;
  placeholder?: string;
}

interface RichTextViewerProps {
  value: Record<string, unknown> | null;
  className?: string;
}

type BlockFormatValue = 'paragraph' | 'h1' | 'h2' | 'h3';

/**
 * Cấu hình extension dùng chung cho cả trình soạn thảo và chế độ xem.
 * Với Tiptap v3, Link và Underline đã tích hợp sẵn trong StarterKit.
 */
export function createRichTextExtensions(placeholder?: string): Extensions {
  const extensions: Extensions = [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      link: {
        openOnClick: false,
        autolink: true,
        HTMLAttributes: {
          rel: 'noopener noreferrer',
          target: '_blank',
        },
      },
    }),
    TaskList,
    TaskItem.configure({ nested: true }),
  ];

  if (placeholder) {
    extensions.push(Placeholder.configure({ placeholder }));
  }

  return extensions;
}

/**
 * Trích xuất văn bản thuần từ nội dung JSON của Tiptap để làm tiêu đề fallback.
 */
export function extractTextFromRichContent(content: Record<string, unknown> | null | undefined): string {
  if (!content) return '';
  const parts: string[] = [];
  const walk = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    const obj = node as { text?: unknown; content?: unknown[] };
    if (typeof obj.text === 'string') {
      parts.push(obj.text);
    }
    if (Array.isArray(obj.content)) {
      for (const child of obj.content) {
        walk(child);
      }
      if (parts.length > 0 && !parts[parts.length - 1].endsWith(' ')) {
        parts.push(' ');
      }
    }
  };
  walk(content);
  return parts.join('').replace(/\s+/g, ' ').trim();
}

export function RichTextViewer({ value, className = '' }: RichTextViewerProps) {
  const editor = useEditor({
    extensions: createRichTextExtensions(),
    content: (value as JSONContent | null) ?? '',
    editable: false,
  });

  useEffect(() => {
    if (!editor) return;
    const incoming = value ? JSON.stringify(value) : '';
    const current = JSON.stringify(editor.getJSON());
    if (value && current !== incoming) {
      editor.commands.setContent(value as JSONContent, { emitUpdate: false });
    }
  }, [editor, value]);

  if (!editor || !value) return null;

  return (
    <div className={`tiptap-editor tiptap-viewer ${className}`}>
      <EditorContent editor={editor} />
    </div>
  );
}

export function RichTextEditor({
  value,
  onChange,
  placeholder = 'Viết bất cứ điều gì bạn muốn ghi lại…',
}: RichTextEditorProps) {
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const contextMenuRef = useRef<HTMLDivElement>(null);
  const [, setSelectionTick] = useState(0);

  const editor = useEditor({
    extensions: createRichTextExtensions(placeholder),
    content: (value as JSONContent | null) ?? '',
    onUpdate: ({ editor: ed }) => {
      onChange(ed.getJSON() as Record<string, unknown>);
      setSelectionTick((t) => t + 1);
    },
    onSelectionUpdate: () => {
      setSelectionTick((t) => t + 1);
    },
    onTransaction: () => {
      setSelectionTick((t) => t + 1);
    },
  });

  // Đồng bộ lại nội dung khi load ghi chú từ DB hoặc chuyển qua lại giữa các loại
  useEffect(() => {
    if (!editor) return;
    const current = JSON.stringify(editor.getJSON());
    const incoming = value ? JSON.stringify(value) : '';
    if (!value && !editor.isEmpty) {
      editor.commands.clearContent(false);
    } else if (value && current !== incoming) {
      editor.commands.setContent(value as JSONContent, { emitUpdate: false });
    }
  }, [editor, value]);

  // Đóng context menu khi click ra ngoài, nhấn Escape hoặc cuộn trang
  useEffect(() => {
    if (!contextMenu) return;
    const handleMouseDown = (e: MouseEvent) => {
      if (contextMenuRef.current && !contextMenuRef.current.contains(e.target as Node)) {
        setContextMenu(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setContextMenu(null);
        editor?.commands.focus();
      }
    };
    const handleScroll = () => setContextMenu(null);

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [contextMenu, editor]);

  if (!editor) {
    return (
      <div className="rounded-xl border border-light-outline-variant bg-white min-h-[380px] p-6 text-body-sm text-light-on-surface-variant">
        Đang khởi tạo trình soạn thảo...
      </div>
    );
  }

  const activeBlockFormat: BlockFormatValue = editor.isActive('heading', { level: 1 })
    ? 'h1'
    : editor.isActive('heading', { level: 2 })
    ? 'h2'
    : editor.isActive('heading', { level: 3 })
    ? 'h3'
    : 'paragraph';

  const handleBlockFormatChange = (next: BlockFormatValue) => {
    const chain = editor.chain().focus();
    if (next === 'paragraph') {
      chain.setParagraph().run();
    } else if (next === 'h1') {
      chain.setHeading({ level: 1 }).run();
    } else if (next === 'h2') {
      chain.setHeading({ level: 2 }).run();
    } else {
      chain.setHeading({ level: 3 }).run();
    }
  };

  const handleOpenLinkForm = () => {
    const previousUrl = (editor.getAttributes('link').href as string | undefined) || '';
    setLinkUrl(previousUrl);
    setShowLinkInput((v) => !v);
  };

  const handleApplyLink = () => {
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
    } else {
      const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      editor.chain().focus().extendMarkRange('link').setLink({ href: normalized }).run();
    }
    setShowLinkInput(false);
    setLinkUrl('');
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    // Chỉ mở menu định dạng khi người dùng đang bôi đen chữ
    if (editor.state.selection.empty) return;
    e.preventDefault();

    const menuWidth = 236;
    const menuHeight = 390;
    const x = Math.min(e.clientX, window.innerWidth - menuWidth - 12);
    const y = Math.min(e.clientY, window.innerHeight - menuHeight - 12);
    setContextMenu({ x: Math.max(12, x), y: Math.max(12, y) });
  };

  const runContextCommand = (action: () => void) => {
    action();
    setContextMenu(null);
  };

  const canUndo = editor.can().undo();

  const toolbarBtnClass =
    'px-2 py-1.5 rounded text-label-md font-label inline-flex items-center justify-center min-w-[32px] h-8 transition-colors border border-transparent text-light-on-surface-variant hover:bg-light-surface-container aria-[pressed=true]:bg-light-secondary-container aria-[pressed=true]:text-light-on-secondary-container aria-[pressed=true]:border-light-secondary/40 aria-[disabled=true]:opacity-40 aria-[disabled=true]:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-light-primary';

  return (
    <div className="rounded-xl border border-light-outline-variant bg-white shadow-[0_1px_3px_rgba(20,38,66,0.05)] overflow-hidden">
      {/* Formatting Toolbar */}
      <div
        role="toolbar"
        aria-label="Thanh định dạng văn bản"
        className="flex flex-wrap items-center gap-1.5 px-3 py-2.5 sm:px-4 border-b border-light-outline-variant bg-light-surface-container-low"
      >
        <select
          aria-label="Kiểu văn bản"
          title="Chọn kiểu văn bản"
          value={activeBlockFormat}
          onChange={(e) => handleBlockFormatChange(e.target.value as BlockFormatValue)}
          className="h-8 rounded border border-light-outline-variant bg-white px-2.5 py-1 text-label-md font-label text-light-on-surface min-w-[144px]"
        >
          <option value="paragraph">Văn bản thường</option>
          <option value="h1">Tiêu đề 1</option>
          <option value="h2">Tiêu đề 2</option>
          <option value="h3">Tiêu đề 3</option>
        </select>

        <span
          role="separator"
          aria-orientation="vertical"
          className="h-5 w-px bg-light-outline-variant mx-0.5 hidden sm:inline-block"
        />

        <div role="group" aria-label="Kiểu chữ" className="flex items-center gap-1">
          <button
            type="button"
            aria-label="In đậm"
            aria-pressed={editor.isActive('bold')}
            title="In đậm (Ctrl+B)"
            onClick={() => editor.chain().focus().toggleBold().run()}
            className={toolbarBtnClass}
          >
            <span className="font-bold">B</span>
          </button>
          <button
            type="button"
            aria-label="In nghiêng"
            aria-pressed={editor.isActive('italic')}
            title="In nghiêng (Ctrl+I)"
            onClick={() => editor.chain().focus().toggleItalic().run()}
            className={toolbarBtnClass}
          >
            <span className="italic font-serif">I</span>
          </button>
          <button
            type="button"
            aria-label="Gạch chân"
            aria-pressed={editor.isActive('underline')}
            title="Gạch chân (Ctrl+U)"
            onClick={() => editor.chain().focus().toggleUnderline().run()}
            className={toolbarBtnClass}
          >
            <span className="underline underline-offset-2">U</span>
          </button>
        </div>

        <span
          role="separator"
          aria-orientation="vertical"
          className="h-5 w-px bg-light-outline-variant mx-0.5 hidden sm:inline-block"
        />

        <div role="group" aria-label="Danh sách" className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Danh sách gạch đầu dòng"
            aria-pressed={editor.isActive('bulletList')}
            title="Danh sách gạch đầu dòng (- )"
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            className={toolbarBtnClass}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              format_list_bulleted
            </span>
          </button>
          <button
            type="button"
            aria-label="Danh sách đánh số"
            aria-pressed={editor.isActive('orderedList')}
            title="Danh sách đánh số (1. )"
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            className={toolbarBtnClass}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              format_list_numbered
            </span>
          </button>
          <button
            type="button"
            aria-label="Checklist"
            aria-pressed={editor.isActive('taskList')}
            title="Checklist ([ ] )"
            onClick={() => editor.chain().focus().toggleTaskList().run()}
            className={toolbarBtnClass}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              checklist
            </span>
          </button>
        </div>

        <span
          role="separator"
          aria-orientation="vertical"
          className="h-5 w-px bg-light-outline-variant mx-0.5 hidden sm:inline-block"
        />

        <div role="group" aria-label="Liên kết, trích dẫn và mã nguồn" className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Chèn liên kết"
            aria-pressed={editor.isActive('link') || showLinkInput}
            title="Chèn liên kết"
            onClick={handleOpenLinkForm}
            className={toolbarBtnClass}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              link
            </span>
          </button>
          <button
            type="button"
            aria-label="Trích dẫn"
            aria-pressed={editor.isActive('blockquote')}
            title="Trích dẫn (> )"
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
            className={toolbarBtnClass}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              format_quote
            </span>
          </button>
          <button
            type="button"
            aria-label="Khối code"
            aria-pressed={editor.isActive('codeBlock')}
            title="Khối code (```)"
            onClick={() => editor.chain().focus().toggleCodeBlock().run()}
            className={toolbarBtnClass}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              code
            </span>
          </button>
        </div>

        <span
          role="separator"
          aria-orientation="vertical"
          className="h-5 w-px bg-light-outline-variant mx-0.5 hidden sm:inline-block"
        />

        <div role="group" aria-label="Lịch sử" className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Hoàn tác"
            aria-disabled={!canUndo}
            title="Hoàn tác (Ctrl+Z)"
            onClick={() => canUndo && editor.chain().focus().undo().run()}
            className={toolbarBtnClass}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              undo
            </span>
          </button>
        </div>
      </div>

      {/* Inline Link Input */}
      {showLinkInput && (
        <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 bg-light-surface-container-low/70 border-b border-light-outline-variant">
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleApplyLink();
              } else if (e.key === 'Escape') {
                setShowLinkInput(false);
              }
            }}
            placeholder="https://example.com"
            aria-label="Địa chỉ liên kết"
            className="flex-1 min-w-[200px] rounded border border-light-outline-variant bg-white px-2.5 py-1 text-body-sm"
            autoFocus
          />
          <button
            type="button"
            onClick={handleApplyLink}
            className="px-3 py-1 rounded bg-light-primary text-light-on-primary font-label text-label-md"
          >
            Áp dụng
          </button>
          <button
            type="button"
            onClick={() => {
              editor.chain().focus().extendMarkRange('link').unsetLink().run();
              setShowLinkInput(false);
              setLinkUrl('');
            }}
            className="px-2.5 py-1 rounded border border-light-outline-variant bg-white text-light-on-surface-variant font-label text-label-md"
          >
            Gỡ link
          </button>
        </div>
      )}

      {/* Editor Page Area */}
      <div
        onClick={() => editor.chain().focus().run()}
        onContextMenu={handleContextMenu}
        className="tiptap-editor px-4 py-4 sm:px-7 sm:py-6 cursor-text bg-white"
      >
        <EditorContent editor={editor} />
      </div>

      {/* Selection Context Menu */}
      {contextMenu && (
        <div
          ref={contextMenuRef}
          role="menu"
          aria-label="Định dạng vùng chữ đã chọn"
          style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
          className="fixed z-50 w-[236px] rounded-lg border border-light-outline-variant bg-white p-1.5 shadow-[0_12px_28px_-6px_rgba(20,38,66,0.2),0_2px_8px_-2px_rgba(20,38,66,0.08)]"
        >
          <div className="px-2 py-1 font-label text-[11px] font-semibold uppercase tracking-wide text-light-on-surface-variant">
            Định dạng chữ
          </div>

          <div className="grid grid-cols-3 gap-1 px-1 pb-1.5">
            {(
              [
                { label: 'B', title: 'Đậm', active: editor.isActive('bold'), cls: 'font-bold', run: () => editor.chain().focus().toggleBold().run() },
                { label: 'I', title: 'Nghiêng', active: editor.isActive('italic'), cls: 'italic font-serif', run: () => editor.chain().focus().toggleItalic().run() },
                { label: 'U', title: 'Gạch chân', active: editor.isActive('underline'), cls: 'underline underline-offset-2', run: () => editor.chain().focus().toggleUnderline().run() },
              ] as const
            ).map((item) => (
              <button
                key={item.title}
                type="button"
                role="menuitem"
                title={item.title}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runContextCommand(item.run)}
                className={`h-8 rounded border text-label-md transition-colors ${item.cls} ${
                  item.active
                    ? 'bg-light-secondary-container text-light-on-secondary-container border-light-secondary/40'
                    : 'bg-light-surface-container-low text-light-on-surface border-transparent hover:bg-light-surface-container'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="h-px bg-light-outline-variant my-1" />

          <div className="flex flex-col gap-0.5">
            {(
              [
                { label: 'Văn bản thường', icon: 'notes', active: activeBlockFormat === 'paragraph', run: () => handleBlockFormatChange('paragraph') },
                { label: 'Tiêu đề 1', icon: 'format_h1', active: activeBlockFormat === 'h1', run: () => handleBlockFormatChange('h1') },
                { label: 'Tiêu đề 2', icon: 'format_h2', active: activeBlockFormat === 'h2', run: () => handleBlockFormatChange('h2') },
                { label: 'Tiêu đề 3', icon: 'format_h3', active: activeBlockFormat === 'h3', run: () => handleBlockFormatChange('h3') },
              ] as const
            ).map((item) => (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runContextCommand(item.run)}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded text-left text-body-sm transition-colors ${
                  item.active
                    ? 'bg-light-secondary-container text-light-on-secondary-container font-medium'
                    : 'text-light-on-surface hover:bg-light-surface-container-low'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                    {item.icon}
                  </span>
                  {item.label}
                </span>
              </button>
            ))}
          </div>

          <div className="h-px bg-light-outline-variant my-1" />

          <div className="flex flex-col gap-0.5">
            {(
              [
                { label: 'Danh sách gạch đầu dòng', icon: 'format_list_bulleted', active: editor.isActive('bulletList'), run: () => editor.chain().focus().toggleBulletList().run() },
                { label: 'Danh sách đánh số', icon: 'format_list_numbered', active: editor.isActive('orderedList'), run: () => editor.chain().focus().toggleOrderedList().run() },
                { label: 'Checklist', icon: 'checklist', active: editor.isActive('taskList'), run: () => editor.chain().focus().toggleTaskList().run() },
                { label: 'Trích dẫn', icon: 'format_quote', active: editor.isActive('blockquote'), run: () => editor.chain().focus().toggleBlockquote().run() },
                { label: 'Khối code', icon: 'code', active: editor.isActive('codeBlock'), run: () => editor.chain().focus().toggleCodeBlock().run() },
                {
                  label: 'Chèn liên kết',
                  icon: 'link',
                  active: editor.isActive('link'),
                  run: () => {
                    const prev = (editor.getAttributes('link').href as string | undefined) || '';
                    setLinkUrl(prev);
                    setShowLinkInput(true);
                  },
                },
              ] as const
            ).map((item) => (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runContextCommand(item.run)}
                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-left text-body-sm transition-colors ${
                  item.active
                    ? 'bg-light-secondary-container text-light-on-secondary-container font-medium'
                    : 'text-light-on-surface hover:bg-light-surface-container-low'
                }`}
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  {item.icon}
                </span>
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
