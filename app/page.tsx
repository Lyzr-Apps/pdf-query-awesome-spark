'use client'

import { useState, useRef, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Separator } from '@/components/ui/separator'
import { callAIAgent } from '@/lib/aiAgent'
import { useRAGKnowledgeBase, type RAGDocument } from '@/lib/ragKnowledgeBase'
import { cn } from '@/lib/utils'
import {
  Search,
  Plus,
  Loader2,
  FileText,
  Trash2,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  AlertCircle,
  Upload,
  File,
  X
} from 'lucide-react'

// Agent and RAG IDs from workflow.json
const AGENT_ID = '697a4c2824d446a6625b1042'
const RAG_ID = '697a4c11b8b4bafdd041465d'

// TypeScript interfaces from actual_test_response
interface Source {
  document_name?: string
  page?: number
  text?: string
  excerpt?: string
  [key: string]: any
}

interface AgentResult {
  answer: string
  sources: Source[]
  confidence: number
  has_answer: boolean
  conversation_context: string
  error_message: string
}

interface AgentResponse {
  status: 'success' | 'error'
  result: AgentResult
  metadata?: {
    agent_name: string
    timestamp: string
  }
}

interface Message {
  id: string
  role: 'user' | 'agent'
  content: string
  response?: AgentResponse
  timestamp: Date
}

// Document Card Component (defined outside to prevent re-creation)
function DocumentCard({ doc, onDelete, loading }: { doc: RAGDocument; onDelete: (name: string) => void; loading: boolean }) {
  const getFileIcon = (fileType: string) => {
    if (fileType === 'pdf') {
      return <FileText className="h-5 w-5 text-red-400" />
    }
    return <File className="h-5 w-5 text-gray-400" />
  }

  return (
    <div className="flex items-center justify-between p-3 bg-slate-800/50 rounded-lg border border-slate-700 hover:border-slate-600 transition-colors">
      <div className="flex items-center gap-3 flex-1 min-w-0">
        {getFileIcon(doc.fileType)}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-white truncate">{doc.fileName}</p>
          <div className="flex items-center gap-2 text-xs text-gray-400 mt-0.5">
            {doc.documentCount && <span>{doc.documentCount} chunks</span>}
            {doc.uploadDate && (
              <span className="text-gray-500">
                {new Date(doc.uploadDate).toLocaleDateString()}
              </span>
            )}
          </div>
        </div>
      </div>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => onDelete(doc.fileName)}
        disabled={loading}
        className="text-red-400 hover:text-red-300 hover:bg-red-950/50 ml-2"
      >
        <Trash2 className="h-4 w-4" />
      </Button>
    </div>
  )
}

// Source Citation Badge Component
function CitationBadge({ source, onClick }: { source: Source; onClick: () => void }) {
  const docName = source.document_name || 'Unknown'
  const page = source.page || source.page_number || 'N/A'

  return (
    <Badge
      variant="outline"
      className="bg-cyan-500/10 border-cyan-500/50 text-cyan-400 hover:bg-cyan-500/20 cursor-pointer transition-colors"
      onClick={onClick}
    >
      [{docName}, p.{page}]
    </Badge>
  )
}

// Source Excerpt Card Component
function SourceExcerpt({ source, highlighted }: { source: Source; highlighted: boolean }) {
  const docName = source.document_name || 'Unknown Document'
  const page = source.page || source.page_number || 'N/A'
  const text = source.text || source.excerpt || 'No excerpt available'

  return (
    <Card className={cn(
      "bg-slate-800/50 border-slate-700 transition-all",
      highlighted && "border-cyan-500/50 bg-cyan-950/20"
    )}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between mb-2">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-cyan-400" />
            <span className="text-sm font-medium text-white">{docName}</span>
          </div>
          <Badge variant="outline" className="text-xs text-gray-400 border-gray-600">
            Page {page}
          </Badge>
        </div>
        <p className="text-sm text-gray-300 leading-relaxed">{text}</p>
      </CardContent>
    </Card>
  )
}

// Message Bubble Component
function MessageBubble({ message, onCitationClick }: { message: Message; onCitationClick: (index: number) => void }) {
  const [sourcesExpanded, setSourcesExpanded] = useState(false)
  const [highlightedSource, setHighlightedSource] = useState<number | null>(null)

  if (message.role === 'user') {
    return (
      <div className="flex justify-end mb-4">
        <div className="max-w-[70%] bg-slate-700/50 rounded-2xl px-4 py-3 border border-slate-600">
          <p className="text-white text-sm">{message.content}</p>
        </div>
      </div>
    )
  }

  // Agent message
  const response = message.response
  const hasError = response?.status === 'error' || !response?.result?.has_answer
  const answer = response?.result?.answer || response?.result?.error_message || 'No response available'
  const sources = response?.result?.sources || []

  return (
    <div className="flex justify-start mb-6">
      <div className="max-w-[85%]">
        {/* Answer Text */}
        <div className="bg-slate-800/50 rounded-2xl px-4 py-3 border border-slate-700">
          {hasError ? (
            <div className="flex items-start gap-2">
              <AlertCircle className="h-5 w-5 text-amber-400 flex-shrink-0 mt-0.5" />
              <p className="text-amber-200 text-sm">{answer}</p>
            </div>
          ) : (
            <p className="text-white text-sm leading-relaxed">{answer}</p>
          )}

          {/* Inline Citations */}
          {!hasError && sources.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-slate-700">
              {sources.map((source, idx) => (
                <CitationBadge
                  key={idx}
                  source={source}
                  onClick={() => {
                    setSourcesExpanded(true)
                    setHighlightedSource(idx)
                    onCitationClick(idx)
                    setTimeout(() => setHighlightedSource(null), 2000)
                  }}
                />
              ))}
            </div>
          )}
        </div>

        {/* View Sources Toggle */}
        {!hasError && sources.length > 0 && (
          <div className="mt-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSourcesExpanded(!sourcesExpanded)}
              className="text-cyan-400 hover:text-cyan-300 hover:bg-cyan-950/30 h-auto py-1"
            >
              {sourcesExpanded ? (
                <>
                  <ChevronUp className="h-4 w-4 mr-1" />
                  Hide Sources
                </>
              ) : (
                <>
                  <ChevronDown className="h-4 w-4 mr-1" />
                  View Sources ({sources.length})
                </>
              )}
            </Button>

            {/* Expanded Source Excerpts */}
            {sourcesExpanded && (
              <div className="mt-3 space-y-2">
                {sources.map((source, idx) => (
                  <SourceExcerpt
                    key={idx}
                    source={source}
                    highlighted={highlightedSource === idx}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export default function Home() {
  // State management
  const [messages, setMessages] = useState<Message[]>([])
  const [inputValue, setInputValue] = useState('')
  const [loading, setLoading] = useState(false)
  const [uploadModalOpen, setUploadModalOpen] = useState(false)
  const [sessionId] = useState(() => `session_${Date.now()}`)
  const [searchFilter, setSearchFilter] = useState('')

  const scrollAreaRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // RAG Knowledge Base hook
  const {
    documents,
    loading: docsLoading,
    error: docsError,
    fetchDocuments,
    uploadDocument,
    removeDocuments,
  } = useRAGKnowledgeBase()

  const [isDragging, setIsDragging] = useState(false)
  const [uploadProgress, setUploadProgress] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Fetch documents on mount
  useEffect(() => {
    fetchDocuments(RAG_ID)
  }, [])

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    if (scrollAreaRef.current) {
      const scrollContainer = scrollAreaRef.current.querySelector('[data-radix-scroll-area-viewport]')
      if (scrollContainer) {
        scrollContainer.scrollTop = scrollContainer.scrollHeight
      }
    }
  }, [messages])

  // File upload handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
  }

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)

    const files = Array.from(e.dataTransfer.files)
    if (files.length > 0) {
      await handleFileUpload(files[0])
    }
  }

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (files && files.length > 0) {
      await handleFileUpload(files[0])
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const handleFileUpload = async (file: File) => {
    if (!file.type.includes('pdf')) {
      alert('Only PDF files are supported')
      return
    }

    setUploadProgress(`Uploading ${file.name}...`)

    const result = await uploadDocument(RAG_ID, file)

    if (result.success) {
      setUploadProgress('Processing and indexing...')
      setTimeout(async () => {
        await fetchDocuments(RAG_ID)
        setUploadProgress(null)
        setUploadModalOpen(false)
      }, 1500)
    } else {
      setUploadProgress(null)
      alert(result.error || 'Upload failed')
    }
  }

  const handleDeleteDocument = async (fileName: string) => {
    const result = await removeDocuments(RAG_ID, [fileName])
    if (!result.success) {
      alert(result.error || 'Delete failed')
    }
  }

  // Search/chat handler
  const handleSearch = async () => {
    if (!inputValue.trim() || loading) return

    const userMessage: Message = {
      id: `msg_${Date.now()}_user`,
      role: 'user',
      content: inputValue,
      timestamp: new Date(),
    }

    setMessages(prev => [...prev, userMessage])
    const currentInput = inputValue
    setInputValue('')
    setLoading(true)

    try {
      const result = await callAIAgent(currentInput, AGENT_ID, {
        session_id: sessionId,
      })

      const agentMessage: Message = {
        id: `msg_${Date.now()}_agent`,
        role: 'agent',
        content: '',
        response: result.response as AgentResponse,
        timestamp: new Date(),
      }

      setMessages(prev => [...prev, agentMessage])
    } catch (error) {
      const errorMessage: Message = {
        id: `msg_${Date.now()}_error`,
        role: 'agent',
        content: '',
        response: {
          status: 'error',
          result: {
            answer: '',
            sources: [],
            confidence: 0,
            has_answer: false,
            conversation_context: '',
            error_message: 'Network error. Please try again.',
          },
        },
        timestamp: new Date(),
      }
      setMessages(prev => [...prev, errorMessage])
    } finally {
      setLoading(false)
      inputRef.current?.focus()
    }
  }

  const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSearch()
    }
  }

  const handleNewSearch = () => {
    setMessages([])
    setInputValue('')
    inputRef.current?.focus()
  }

  const handleCitationClick = (index: number) => {
    // Handled by MessageBubble component
  }

  // Filter documents
  const filteredDocuments = documents?.filter(doc =>
    doc.fileName.toLowerCase().includes(searchFilter.toLowerCase())
  ) || []

  const hasDocuments = documents && documents.length > 0

  return (
    <div className="h-screen bg-slate-950 flex overflow-hidden">
      {/* Left Sidebar - Document Library */}
      <div className="w-80 bg-slate-900 border-r border-slate-800 flex flex-col">
        {/* Sidebar Header */}
        <div className="p-4 border-b border-slate-800">
          <div className="flex items-center gap-2 mb-4">
            <div className="h-8 w-8 bg-cyan-500 rounded-lg flex items-center justify-center">
              <Search className="h-5 w-5 text-white" />
            </div>
            <h1 className="text-lg font-bold text-white">DocuSearch AI</h1>
          </div>
          <Button
            onClick={() => setUploadModalOpen(true)}
            className="w-full bg-cyan-600 hover:bg-cyan-700 text-white"
          >
            <Plus className="h-4 w-4 mr-2" />
            Add Documents
          </Button>
        </div>

        {/* Document Search Filter */}
        <div className="p-4 border-b border-slate-800">
          <Input
            placeholder="Filter documents..."
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            className="bg-slate-800 border-slate-700 text-white placeholder:text-gray-500"
          />
        </div>

        {/* Document List */}
        <ScrollArea className="flex-1 px-4">
          {docsLoading && !documents ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 text-cyan-400 animate-spin" />
            </div>
          ) : docsError ? (
            <div className="py-4 px-3 bg-red-950/20 border border-red-900/50 rounded-lg">
              <p className="text-sm text-red-400">{docsError}</p>
            </div>
          ) : !hasDocuments ? (
            <div className="py-8 text-center">
              <FileText className="h-12 w-12 text-gray-600 mx-auto mb-3" />
              <p className="text-sm text-gray-400 mb-1">No documents yet</p>
              <p className="text-xs text-gray-500">Upload PDFs to get started</p>
            </div>
          ) : filteredDocuments.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm text-gray-400">No matching documents</p>
            </div>
          ) : (
            <div className="space-y-2 py-4">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
                  Documents ({filteredDocuments.length})
                </h3>
                {documents && documents.length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => fetchDocuments(RAG_ID)}
                    disabled={docsLoading}
                    className="h-6 text-gray-400 hover:text-white"
                  >
                    <RefreshCw className={cn("h-3 w-3", docsLoading && "animate-spin")} />
                  </Button>
                )}
              </div>
              {filteredDocuments.map((doc) => (
                <DocumentCard
                  key={doc.fileName}
                  doc={doc}
                  onDelete={handleDeleteDocument}
                  loading={docsLoading}
                />
              ))}
            </div>
          )}
        </ScrollArea>
      </div>

      {/* Main Chat Panel */}
      <div className="flex-1 flex flex-col bg-slate-950">
        {/* Header */}
        <div className="h-16 border-b border-slate-800 flex items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <h2 className="text-white font-semibold">Knowledge Search</h2>
            {messages.length > 0 && (
              <Badge variant="outline" className="text-gray-400 border-gray-700">
                {messages.filter(m => m.role === 'user').length} questions
              </Badge>
            )}
          </div>
          {messages.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleNewSearch}
              className="border-slate-700 text-gray-300 hover:text-white hover:bg-slate-800"
            >
              <Plus className="h-4 w-4 mr-2" />
              New Search
            </Button>
          )}
        </div>

        {/* Chat Messages Area */}
        <ScrollArea className="flex-1 px-6" ref={scrollAreaRef}>
          <div className="max-w-4xl mx-auto py-6">
            {messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full min-h-[400px]">
                <div className="text-center max-w-md">
                  <div className="h-16 w-16 bg-cyan-500/10 rounded-2xl flex items-center justify-center mx-auto mb-4">
                    <Search className="h-8 w-8 text-cyan-400" />
                  </div>
                  <h3 className="text-2xl font-bold text-white mb-2">
                    {hasDocuments ? 'Ask anything about your documents' : 'Upload documents to get started'}
                  </h3>
                  <p className="text-gray-400 mb-6">
                    {hasDocuments
                      ? 'Search across your knowledge base with AI-powered answers and source citations'
                      : 'Add PDF documents to build your searchable knowledge base'}
                  </p>
                  {!hasDocuments && (
                    <Button
                      onClick={() => setUploadModalOpen(true)}
                      className="bg-cyan-600 hover:bg-cyan-700 text-white"
                    >
                      <Upload className="h-4 w-4 mr-2" />
                      Upload Your First Document
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-1">
                {messages.map((message) => (
                  <MessageBubble
                    key={message.id}
                    message={message}
                    onCitationClick={handleCitationClick}
                  />
                ))}
                {loading && (
                  <div className="flex justify-start mb-4">
                    <div className="bg-slate-800/50 rounded-2xl px-4 py-3 border border-slate-700">
                      <div className="flex items-center gap-2">
                        <Loader2 className="h-4 w-4 text-cyan-400 animate-spin" />
                        <span className="text-sm text-gray-400">Searching...</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </ScrollArea>

        {/* Search Input Bar */}
        <div className="border-t border-slate-800 p-4">
          <div className="max-w-4xl mx-auto">
            <div className="flex items-center gap-3 bg-slate-900 rounded-2xl px-4 py-2 border border-slate-700 focus-within:border-cyan-500/50 transition-colors">
              <Input
                ref={inputRef}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder={hasDocuments ? "Ask anything about your documents..." : "Upload documents first to start searching..."}
                disabled={loading || !hasDocuments}
                className="flex-1 bg-transparent border-0 text-white placeholder:text-gray-500 focus-visible:ring-0 focus-visible:ring-offset-0"
              />
              <Button
                onClick={handleSearch}
                disabled={loading || !inputValue.trim() || !hasDocuments}
                size="sm"
                className="bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl disabled:opacity-50"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
              </Button>
            </div>
            {hasDocuments && (
              <p className="text-xs text-gray-500 mt-2 text-center">
                Press Enter to search
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Upload Modal */}
      <Dialog open={uploadModalOpen} onOpenChange={setUploadModalOpen}>
        <DialogContent className="bg-slate-900 border-slate-700 text-white max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-white">Add Documents</DialogTitle>
            <DialogDescription className="text-gray-400">
              Upload PDF documents to add them to your knowledge base
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Upload Dropzone */}
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={cn(
                'border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all',
                isDragging
                  ? 'border-cyan-500 bg-cyan-500/5'
                  : 'border-slate-700 hover:border-cyan-500/50 hover:bg-slate-800/50'
              )}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf"
                onChange={handleFileSelect}
                className="hidden"
              />
              <Upload className="mx-auto h-12 w-12 text-gray-500 mb-3" />
              {uploadProgress ? (
                <div className="space-y-2">
                  <Loader2 className="h-6 w-6 text-cyan-400 animate-spin mx-auto" />
                  <p className="text-sm text-cyan-400">{uploadProgress}</p>
                </div>
              ) : (
                <>
                  <p className="text-sm text-gray-300 mb-1">
                    Drag and drop or click to upload
                  </p>
                  <p className="text-xs text-gray-500">
                    PDF files supported
                  </p>
                </>
              )}
            </div>

            {/* Current Documents in Modal */}
            {hasDocuments && (
              <>
                <Separator className="bg-slate-700" />
                <div>
                  <h4 className="text-sm font-medium text-gray-300 mb-2">
                    Current Documents ({documents.length})
                  </h4>
                  <ScrollArea className="max-h-48">
                    <div className="space-y-2">
                      {documents.slice(0, 5).map((doc) => (
                        <div
                          key={doc.fileName}
                          className="flex items-center gap-2 text-sm text-gray-400"
                        >
                          <FileText className="h-4 w-4 text-red-400 flex-shrink-0" />
                          <span className="truncate">{doc.fileName}</span>
                        </div>
                      ))}
                      {documents.length > 5 && (
                        <p className="text-xs text-gray-500 pl-6">
                          ...and {documents.length - 5} more
                        </p>
                      )}
                    </div>
                  </ScrollArea>
                </div>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
