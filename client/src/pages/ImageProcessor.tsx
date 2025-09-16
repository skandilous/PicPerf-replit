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
import { Upload, Wand2, Download, ArrowLeft, Sparkles, ImageIcon, Loader2, Lock } from "lucide-react"
import { Link } from "wouter"
import { useAuth } from "@/hooks/useAuth"
import type { ImageProcessingJob, User } from "@shared/schema"

export default function ImageProcessor() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [prompt, setPrompt] = useState("")
  const [dragOver, setDragOver] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [processedImageUrl, setProcessedImageUrl] = useState<string | null>(null)
  const [currentJobId, setCurrentJobId] = useState<string | null>(null)
  const [selectedFeature, setSelectedFeature] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const { toast } = useToast()
  const { user, isAuthenticated } = useAuth()
  const typedUser = user as User | undefined

  // Check if user has premium access
  const hasPremiumAccess = isAuthenticated && typedUser?.plan && ['starter', 'pro'].includes(typedUser.plan)

  const handlePremiumFeatureClick = (templatePrompt: string, featureName: string, featureId: string) => {
    if (!isAuthenticated) {
      toast({
        title: "Sign In Required",
        description: "Please sign in to access premium features.",
        variant: "destructive",
      })
      return
    }

    if (!hasPremiumAccess) {
      toast({
        title: `${featureName} is Premium`,
        description: "Upgrade to Starter or Pro plan to access platform-specific optimization.",
        variant: "destructive",
      })
      return
    }

    setPrompt(templatePrompt)
    setSelectedFeature(featureId)
  }

  const processingMutation = useMutation({
    mutationFn: async (data: { file: File; prompt: string; feature?: string }) => {
      const formData = new FormData()
      formData.append("image", data.file)
      formData.append("prompt", data.prompt)
      if (data.feature) {
        formData.append("feature", data.feature)
      }
      
      const response = await fetch("/api/process-image", {
        method: "POST",
        body: formData,
      })
      
      if (!response.ok) {
        const errorData = await response.json()
        const error = new Error(errorData.error || "Failed to process image")
        ;(error as any).response = { data: errorData }
        throw error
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
      } else if (error.response?.data?.type === 'premium_required') {
        title = "Premium Feature Required"
        description = "This feature requires a Starter or Pro plan. Upgrade to access platform-specific optimization."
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

    processingMutation.mutate({ 
      file: selectedFile, 
      prompt: prompt.trim(),
      feature: selectedFeature || undefined
    })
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

            {/* Professional Template Selector */}
            <div className="space-y-4">
              <div>
                <h3 className="text-lg font-semibold mb-2">Professional Templates</h3>
                <p className="text-sm text-muted-foreground mb-4">
                  Choose a professional template optimized for specific use cases
                </p>
              </div>
              
              <div className="grid gap-3">
                <Card 
                  className="p-4 cursor-pointer hover-elevate transition-all border-l-4 border-l-ai-accent"
                  onClick={() => setPrompt("You are an expert e-commerce product photo editor. Given an input product photo, your job is to transform it into a polished, high-quality image ready for online marketplaces like Etsy, Amazon, or Shopify. Follow these steps:\n\nEnhancement – Automatically adjust brightness, contrast, saturation, and sharpness so the product looks vibrant and appealing, but still realistic. Remove any noise or blurriness.\n\nBackground cleanup – Remove the original background completely and replace it with either:\na pure white (#FFFFFF) background for a clean Amazon/Etsy look, OR\na subtle lifestyle background (light room, soft shadows, neutral tones) that makes the product stand out.\n\nProduct isolation – Ensure the product edges are crisp, smooth, and well-defined. No background fragments, reflections, or distractions.\n\nConsistency – Keep product colors true to life. Avoid altering the actual product shape, design, or brand details.\n\nOutput – Deliver a square 1:1 ratio image (minimum 1024x1024) with the product centered and framed to maximize visibility, leaving a small amount of white space around the edges.")}
                  data-testid="template-ecommerce"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-ai-gradient-start to-ai-accent flex items-center justify-center flex-shrink-0">
                      <Wand2 className="h-5 w-5 text-white" />
                    </div>
                    <div className="flex-1">
                      <h4 className="font-semibold">E-commerce Product Photography</h4>
                      <p className="text-sm text-muted-foreground mt-1">
                        Professional marketplace-ready product photos with background removal, color enhancement, and optimal framing
                      </p>
                    </div>
                  </div>
                </Card>

                <Card 
                  className="p-4 cursor-pointer hover-elevate transition-all"
                  onClick={() => setPrompt("Transform this portrait into a professional headshot. Enhance skin tone naturally while maintaining realistic texture. Improve lighting to create even, flattering illumination. Soften harsh shadows and enhance eye brightness. Remove any distracting background elements and replace with a subtle, professional backdrop. Ensure the subject's clothing appears crisp and well-lit. Maintain natural proportions and facial features. Output should be suitable for LinkedIn, professional websites, or corporate use.")}
                  data-testid="template-portrait"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center flex-shrink-0">
                      <Sparkles className="h-5 w-5 text-white" />
                    </div>
                    <div className="flex-1">
                      <h4 className="font-semibold">Professional Portrait</h4>
                      <p className="text-sm text-muted-foreground mt-1">
                        Create LinkedIn-ready headshots with enhanced lighting, skin tone, and professional backgrounds
                      </p>
                    </div>
                  </div>
                </Card>

                <Card 
                  className="p-4 cursor-pointer hover-elevate transition-all"
                  onClick={() => setPrompt("Enhance this real estate photo for maximum market appeal. Brighten interior spaces while maintaining natural lighting balance. Enhance architectural details and make rooms appear more spacious. Adjust perspective to show optimal room proportions. Enhance window views and natural light. Remove any clutter or personal items. Ensure walls, floors, and fixtures appear clean and well-maintained. If exterior, enhance landscaping and curb appeal. Colors should be vibrant but realistic for property listings.")}
                  data-testid="template-realestate"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-blue-500 to-teal-500 flex items-center justify-center flex-shrink-0">
                      <ImageIcon className="h-5 w-5 text-white" />
                    </div>
                    <div className="flex-1">
                      <h4 className="font-semibold">Real Estate Photography</h4>
                      <p className="text-sm text-muted-foreground mt-1">
                        Market-ready property photos with enhanced lighting, spaciousness, and architectural details
                      </p>
                    </div>
                  </div>
                </Card>

                <Card 
                  className="p-4 cursor-pointer hover-elevate transition-all"
                  onClick={() => setPrompt("Create a stunning fashion/jewelry photo optimized for high-end retail. Enhance fabric textures and jewelry sparkle while maintaining authentic material appearance. Perfect the lighting to show intricate details and craftsmanship. Remove background distractions and create an elegant, minimalist backdrop. Ensure colors are rich and true-to-life. Highlight the premium quality and fine details of the items. Suitable for luxury brand catalogs, high-end e-commerce, or fashion editorials.")}
                  data-testid="template-fashion"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-rose-500 to-orange-500 flex items-center justify-center flex-shrink-0">
                      <Sparkles className="h-5 w-5 text-white" />
                    </div>
                    <div className="flex-1">
                      <h4 className="font-semibold">Fashion & Jewelry</h4>
                      <p className="text-sm text-muted-foreground mt-1">
                        Luxury retail photography with enhanced textures, sparkle, and elegant backgrounds
                      </p>
                    </div>
                  </div>
                </Card>
              </div>

              {/* Platform-Specific Templates (Premium) */}
              <div className="space-y-4 pt-4 border-t">
                <div>
                  <h3 className="text-lg font-semibold mb-2">Platform-Specific Optimization</h3>
                  <p className="text-sm text-muted-foreground mb-4">
                    Auto-resize and optimize for specific marketplace requirements
                  </p>
                </div>
                
                <div className="grid gap-3">
                  <Card 
                    className={`p-4 transition-all border-l-4 border-l-emerald-500 ${
                      hasPremiumAccess ? 'cursor-pointer hover-elevate' : 'opacity-60 cursor-not-allowed'
                    }`}
                    onClick={() => handlePremiumFeatureClick(
                      "Amazon marketplace optimization",
                      "Amazon Marketplace",
                      "platform_template_amazon"
                    )}
                    data-testid="template-amazon"
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-orange-500 to-yellow-500 flex items-center justify-center flex-shrink-0">
                        {hasPremiumAccess ? (
                          <Wand2 className="h-5 w-5 text-white" />
                        ) : (
                          <Lock className="h-5 w-5 text-white" />
                        )}
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <h4 className="font-semibold">Amazon Marketplace</h4>
                          <Badge variant="secondary" className="text-xs">
                            {hasPremiumAccess ? 'Premium' : 'Locked'}
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground mt-1">
                          {hasPremiumAccess 
                            ? "2000x2000px, white background, 80-85% product fill, optimized for Amazon's guidelines"
                            : "Upgrade to Starter or Pro to unlock Amazon marketplace optimization"
                          }
                        </p>
                      </div>
                    </div>
                  </Card>

                  <Card 
                    className={`p-4 transition-all border-l-4 border-l-pink-500 ${
                      hasPremiumAccess ? 'cursor-pointer hover-elevate' : 'opacity-60 cursor-not-allowed'
                    }`}
                    onClick={() => handlePremiumFeatureClick(
                      "Etsy marketplace optimization",
                      "Etsy Marketplace",
                      "platform_template_etsy"
                    )}
                    data-testid="template-etsy"
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-pink-500 to-rose-500 flex items-center justify-center flex-shrink-0">
                        {hasPremiumAccess ? (
                          <Sparkles className="h-5 w-5 text-white" />
                        ) : (
                          <Lock className="h-5 w-5 text-white" />
                        )}
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <h4 className="font-semibold">Etsy Marketplace</h4>
                          <Badge variant="secondary" className="text-xs">
                            {hasPremiumAccess ? 'Premium' : 'Locked'}
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground mt-1">
                          {hasPremiumAccess 
                            ? "2000x2000px, lifestyle backgrounds, artisanal aesthetic, warm and inviting feel"
                            : "Upgrade to Starter or Pro to unlock Etsy marketplace optimization"
                          }
                        </p>
                      </div>
                    </div>
                  </Card>

                  <Card 
                    className={`p-4 transition-all border-l-4 border-l-purple-500 ${
                      hasPremiumAccess ? 'cursor-pointer hover-elevate' : 'opacity-60 cursor-not-allowed'
                    }`}
                    onClick={() => handlePremiumFeatureClick(
                      "Instagram social optimization",
                      "Instagram Social",
                      "platform_template_instagram"
                    )}
                    data-testid="template-instagram"
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-purple-500 to-indigo-500 flex items-center justify-center flex-shrink-0">
                        {hasPremiumAccess ? (
                          <ImageIcon className="h-5 w-5 text-white" />
                        ) : (
                          <Lock className="h-5 w-5 text-white" />
                        )}
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <h4 className="font-semibold">Instagram Social</h4>
                          <Badge variant="secondary" className="text-xs">
                            {hasPremiumAccess ? 'Premium' : 'Locked'}
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground mt-1">
                          {hasPremiumAccess 
                            ? "1080x1080px, trendy backgrounds, mobile-optimized, high engagement design"
                            : "Upgrade to Starter or Pro to unlock Instagram optimization"
                          }
                        </p>
                      </div>
                    </div>
                  </Card>
                </div>
              </div>
            </div>

            {/* Prompt Input */}
            <div className="space-y-3">
              <label className="text-sm font-medium">Enhancement Prompt</label>
              <Textarea
                placeholder="Describe how you want your image enhanced... e.g., 'Remove background and add a luxury marble background' or 'Make the lighting more professional and add subtle shadows'"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                className="min-h-32"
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