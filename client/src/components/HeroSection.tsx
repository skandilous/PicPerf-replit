import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { ArrowRight, Upload, Wand2, Download } from "lucide-react"
import { useState } from "react"
import { useLocation } from "wouter"
import heroImage from "@assets/generated_images/Product_photo_AI_transformation_21a64627.png"

export default function HeroSection() {
  const [dragOver, setDragOver] = useState(false)
  const [, setLocation] = useLocation()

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
    // Navigate to image processor
    setLocation('/process')
  }

  const handleFileSelect = () => {
    // Navigate to image processor
    setLocation('/process')
  }

  return (
    <section className="relative py-20 lg:py-32 overflow-hidden">
      {/* Background gradient */}
      <div className="absolute inset-0 bg-gradient-to-br from-ai-gradient-start via-ai-gradient-end to-ai-accent opacity-5"></div>
      
      <div className="container max-w-6xl mx-auto px-6 relative">
        <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">
          {/* Left side - Content */}
          <div className="space-y-8">
            <div className="space-y-4">
              <h1 className="text-4xl lg:text-6xl font-bold tracking-tight">
                Create{" "}
                <span className="bg-gradient-to-r from-ai-gradient-start to-ai-accent bg-clip-text text-transparent">
                  studio-quality
                </span>{" "}
                product photos with AI
              </h1>
              <p className="text-xl text-muted-foreground max-w-lg">
                Transform your e-commerce images with automated background removal and AI-enhanced backgrounds. 
                Perfect for Amazon, Etsy, and Instagram.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-4">
              <Button 
                size="lg" 
                className="bg-gradient-to-r from-ai-gradient-start to-ai-gradient-end" 
                onClick={() => setLocation('/process')}
                data-testid="button-start-free-trial"
              >
                Start Free Trial
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
              <Button size="lg" variant="outline" data-testid="button-view-examples">
                View Examples
              </Button>
            </div>

            <div className="flex items-center gap-8 text-sm text-muted-foreground">
              <div className="flex items-center gap-2">
                <div className="h-2 w-2 rounded-full bg-green-500"></div>
                <span>10 free images/month</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-2 w-2 rounded-full bg-green-500"></div>
                <span>No credit card required</span>
              </div>
            </div>
          </div>

          {/* Right side - Demo Upload */}
          <div className="space-y-6">
            <Card 
              className={`p-8 border-2 border-dashed transition-all duration-200 hover-elevate ${
                dragOver ? 'border-ai-accent bg-ai-accent/5' : 'border-border'
              }`}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              data-testid="card-upload-demo"
            >
              <div className="text-center space-y-4">
                <div className="mx-auto w-16 h-16 rounded-full bg-gradient-to-br from-ai-gradient-start to-ai-accent flex items-center justify-center">
                  <Upload className="h-8 w-8 text-white" />
                </div>
                <div>
                  <h3 className="font-semibold text-lg mb-2">Try it now</h3>
                  <p className="text-muted-foreground mb-4">
                    Drag & drop your product image or click to browse
                  </p>
                </div>
                <Button 
                  variant="outline" 
                  onClick={handleFileSelect}
                  data-testid="button-upload-file"
                >
                  Choose Image
                </Button>
              </div>
            </Card>

            {/* Process flow */}
            <div className="flex items-center justify-center gap-4 text-sm text-muted-foreground">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center">
                  <Upload className="h-4 w-4" />
                </div>
                <span>Upload</span>
              </div>
              <ArrowRight className="h-4 w-4" />
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-ai-accent/20 flex items-center justify-center">
                  <Wand2 className="h-4 w-4 text-ai-accent" />
                </div>
                <span>AI Magic</span>
              </div>
              <ArrowRight className="h-4 w-4" />
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-green-100 dark:bg-green-900/20 flex items-center justify-center">
                  <Download className="h-4 w-4 text-green-600" />
                </div>
                <span>Download</span>
              </div>
            </div>
          </div>
        </div>

        {/* Hero image showcase */}
        <div className="mt-16 lg:mt-24">
          <Card className="overflow-hidden shadow-2xl">
            <img 
              src={heroImage} 
              alt="Before and after product photo transformation"
              className="w-full h-auto"
              data-testid="img-hero-showcase"
            />
          </Card>
        </div>
      </div>
    </section>
  )
}