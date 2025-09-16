import { useState, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { useToast } from "@/hooks/use-toast"
import { useMutation, useQuery } from "@tanstack/react-query"
import { queryClient, apiRequest } from "@/lib/queryClient"
import { Upload, Wand2, Download, ArrowLeft, Sparkles, ImageIcon, Loader2 } from "lucide-react"
import { Link } from "wouter"
import type { ImageProcessingJob } from "@shared/schema"

export default function ImageProcessor() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [prompt, setPrompt] = useState("")
  const [dragOver, setDragOver] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [processedImageUrl, setProcessedImageUrl] = useState<string | null>(null)
  const [currentJobId, setCurrentJobId] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const { toast } = useToast()

  const processingMutation = useMutation({
    mutationFn: async (data: { file: File; prompt: string }) => {
      const formData = new FormData()
      formData.append("image", data.file)
      formData.append("prompt", data.prompt)
      
      const response = await fetch("/api/process-image", {
        method: "POST",
        body: formData,
      })
      
      if (!response.ok) {
        throw new Error("Failed to process image")
      }
      
      return response.json()
    },
    onSuccess: (data) => {
      console.log('Processing success:', data)
      if (data.processedImageUrl) {
        setProcessedImageUrl(data.processedImageUrl)
        setCurrentJobId(data.jobId)
      }
      toast({
        title: "Success!",
        description: "Your image has been processed successfully.",
      })
      queryClient.invalidateQueries({ queryKey: ["/api/processing-jobs"] })
    },
    onError: (error: any) => {
      let title = "Error"
      let description = "Failed to process image. Please try again."
      
      // Handle specific error types from the API
      if (error.response?.data?.type === 'quota_exceeded') {
        title = "API Quota Exceeded"
        description = "The free tier of Gemini has daily and per-minute limits. Please try again in a few minutes or upgrade your API plan for higher limits."
      } else if (error.response?.data?.type === 'service_unavailable') {
        title = "Service Unavailable"
        description = "The image processing service is temporarily unavailable. Please try again later."
      } else if (error.response?.data?.error) {
        description = error.response.data.error
      }
      
      toast({
        title,
        description,
        variant: "destructive",
      })
    },
  })

  const { data: recentJobs } = useQuery({
    queryKey: ["/api/processing-jobs"],
    enabled: false, // Only fetch when needed
  })

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(true)
  }

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    
    const files = e.dataTransfer.files
    if (files.length > 0) {
      handleFileSelection(files[0])
    }
  }

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (files && files.length > 0) {
      handleFileSelection(files[0])
    }
  }

  const handleFileSelection = (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast({
        title: "Invalid file",
        description: "Please select an image file (JPG, PNG, etc.)",
        variant: "destructive",
      })
      return
    }

    if (file.size > 10 * 1024 * 1024) { // 10MB limit
      toast({
        title: "File too large",
        description: "Please select an image smaller than 10MB",
        variant: "destructive",
      })
      return
    }

    setSelectedFile(file)
    
    // Create preview URL
    const url = URL.createObjectURL(file)
    setPreviewUrl(url)
  }

  const handleProcessImage = () => {
    if (!selectedFile || !prompt.trim()) {
      toast({
        title: "Missing information",
        description: "Please select an image and enter a prompt",
        variant: "destructive",
      })
      return
    }

    processingMutation.mutate({ file: selectedFile, prompt: prompt.trim() })
  }

  const handleBrowseFiles = () => {
    fileInputRef.current?.click()
  }

  const resetSelection = () => {
    setSelectedFile(null)
    setPreviewUrl(null)
    setPrompt("")
    setProcessedImageUrl(null)
    setCurrentJobId(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ""
    }
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b">
        <div className="container max-w-6xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Link href="/">
                <Button variant="ghost" size="sm" data-testid="button-back-home">
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Back to Home
                </Button>
              </Link>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-r from-ai-gradient-start to-ai-accent flex items-center justify-center">
                  <Sparkles className="h-4 w-4 text-white" />
                </div>
                <h1 className="text-xl font-bold">PicPerf.ai Studio</h1>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container max-w-6xl mx-auto px-6 py-8">
        <div className="grid lg:grid-cols-2 gap-8">
          {/* Left Panel - Upload & Controls */}
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl font-bold mb-2">Transform Your Product Photos</h2>
              <p className="text-muted-foreground">
                Upload your product image and describe how you'd like it enhanced with AI
              </p>
            </div>

            {/* Upload Area */}
            <Card 
              className={`p-8 border-2 border-dashed transition-all duration-200 hover-elevate ${
                dragOver ? 'border-ai-accent bg-ai-accent/5' : 'border-border'
              }`}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              data-testid="card-upload-area"
            >
              {!selectedFile ? (
                <div className="text-center space-y-4">
                  <div className="mx-auto w-16 h-16 rounded-full bg-gradient-to-br from-ai-gradient-start to-ai-accent flex items-center justify-center">
                    <Upload className="h-8 w-8 text-white" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-lg mb-2">Upload your product image</h3>
                    <p className="text-muted-foreground mb-4">
                      Drag & drop your image here or click to browse
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Supports JPG, PNG up to 10MB
                    </p>
                  </div>
                  <Button 
                    variant="outline" 
                    onClick={handleBrowseFiles}
                    data-testid="button-browse-files"
                  >
                    <ImageIcon className="h-4 w-4 mr-2" />
                    Choose Image
                  </Button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-lg bg-ai-accent/20 flex items-center justify-center">
                        <ImageIcon className="h-6 w-6 text-ai-accent" />
                      </div>
                      <div>
                        <p className="font-medium">{selectedFile.name}</p>
                        <p className="text-sm text-muted-foreground">
                          {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
                        </p>
                      </div>
                    </div>
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      onClick={resetSelection}
                      data-testid="button-reset-selection"
                    >
                      Remove
                    </Button>
                  </div>
                  {previewUrl && (
                    <div className="rounded-lg overflow-hidden border">
                      <img 
                        src={previewUrl} 
                        alt="Preview"
                        className="w-full h-48 object-cover"
                        data-testid="img-preview"
                      />
                    </div>
                  )}
                </div>
              )}
            </Card>

            {/* Prompt Input */}
            <div className="space-y-3">
              <label className="text-sm font-medium">Enhancement Prompt</label>
              <Textarea
                placeholder="Describe how you want your image enhanced... e.g., 'Remove background and add a luxury marble background' or 'Make the lighting more professional and add subtle shadows'"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                className="min-h-24"
                data-testid="textarea-prompt"
              />
              <div className="flex flex-wrap gap-2">
                <Badge 
                  variant="outline" 
                  className="cursor-pointer hover-elevate" 
                  onClick={() => setPrompt("Remove background and add a clean white background")}
                  data-testid="badge-preset-white-bg"
                >
                  White Background
                </Badge>
                <Badge 
                  variant="outline" 
                  className="cursor-pointer hover-elevate"
                  onClick={() => setPrompt("Remove background and add a luxury marble background")}
                  data-testid="badge-preset-marble-bg"
                >
                  Marble Background
                </Badge>
                <Badge 
                  variant="outline" 
                  className="cursor-pointer hover-elevate"
                  onClick={() => setPrompt("Enhance lighting and add professional studio shadows")}
                  data-testid="badge-preset-studio-lighting"
                >
                  Studio Lighting
                </Badge>
              </div>
            </div>

            {/* Process Button */}
            <Button 
              size="lg" 
              className="w-full bg-gradient-to-r from-ai-gradient-start to-ai-gradient-end"
              onClick={handleProcessImage}
              disabled={!selectedFile || !prompt.trim() || processingMutation.isPending}
              data-testid="button-process-image"
            >
              {processingMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <Wand2 className="h-4 w-4 mr-2" />
                  Transform with AI
                </>
              )}
            </Button>

            {processingMutation.isPending && (
              <Card className="p-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span>Processing your image...</span>
                    <span>Working on it</span>
                  </div>
                  <Progress value={65} className="h-2" />
                  <p className="text-xs text-muted-foreground">
                    Our AI is enhancing your image using Gemini 2.5 Flash
                  </p>
                </div>
              </Card>
            )}
          </div>

          {/* Right Panel - Results */}
          <div className="space-y-6">
            <div>
              <h3 className="text-xl font-semibold mb-2">Results</h3>
              <p className="text-muted-foreground">
                Your enhanced images will appear here
              </p>
            </div>

            {/* Results */}
            {processedImageUrl ? (
              <div className="space-y-4">
                <Card className="overflow-hidden">
                  <img 
                    src={processedImageUrl} 
                    alt="Processed result"
                    className="w-full h-auto"
                    data-testid="img-processed-result"
                  />
                </Card>
                <div className="flex gap-3">
                  <Button 
                    size="lg" 
                    className="flex-1"
                    onClick={() => {
                      const link = document.createElement('a')
                      link.href = processedImageUrl
                      link.download = `processed-${Date.now()}.png`
                      link.click()
                    }}
                    data-testid="button-download-result"
                  >
                    <Download className="h-4 w-4 mr-2" />
                    Download
                  </Button>
                  <Button 
                    variant="outline" 
                    onClick={() => {
                      setProcessedImageUrl(null)
                      setCurrentJobId(null)
                    }}
                    data-testid="button-clear-result"
                  >
                    Clear
                  </Button>
                </div>
              </div>
            ) : (
              <Card className="p-8 text-center border-dashed">
                <div className="mx-auto w-16 h-16 rounded-full bg-muted flex items-center justify-center mb-4">
                  <Download className="h-8 w-8 text-muted-foreground" />
                </div>
                <h4 className="font-medium mb-2">No processed images yet</h4>
                <p className="text-sm text-muted-foreground">
                  Upload an image and add a prompt to get started
                </p>
              </Card>
            )}
          </div>
        </div>
      </main>

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileInputChange}
        className="hidden"
        data-testid="input-file-hidden"
      />
    </div>
  )
}