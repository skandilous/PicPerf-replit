import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Scissors, Palette, Smartphone, Zap, Shield, Sparkles } from "lucide-react"
import backgroundsImage from "@assets/generated_images/Background_template_collection_667742cb.png"

export default function FeaturesSection() {
  const features = [
    {
      icon: Scissors,
      title: "AI Background Removal",
      description: "Automatically remove backgrounds with precision AI technology. No manual editing required.",
      badge: "Popular"
    },
    {
      icon: Palette,
      title: "Professional Backgrounds",
      description: "Choose from studio-quality backgrounds including white, gradients, and lifestyle scenes.",
      badge: null
    },
    {
      icon: Smartphone,
      title: "Platform Optimization",
      description: "Auto-resize for Amazon, Etsy, Instagram stories and feed with perfect dimensions.",
      badge: "New"
    },
    {
      icon: Zap,
      title: "Lightning Fast",
      description: "Process images in seconds with our optimized AI pipeline. No waiting around.",
      badge: null
    },
    {
      icon: Shield,
      title: "Secure & Private",
      description: "Your images are processed securely and automatically deleted after 30 days.",
      badge: null
    },
    {
      icon: Sparkles,
      title: "Batch Processing",
      description: "Upload multiple images at once and process them all with consistent quality.",
      badge: "Pro"
    }
  ]

  return (
    <section id="features" className="py-20 lg:py-32 bg-muted/30">
      <div className="container max-w-6xl mx-auto px-6">
        <div className="text-center mb-16">
          <h2 className="text-3xl lg:text-5xl font-bold mb-4">
            Everything you need for{" "}
            <span className="bg-gradient-to-r from-ai-gradient-start to-ai-accent bg-clip-text text-transparent">
              perfect photos
            </span>
          </h2>
          <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
            Professional-grade tools powered by AI to transform your product photos 
            and boost your e-commerce sales.
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 mb-16">
          {features.map((feature, index) => (
            <Card key={index} className="relative hover-elevate transition-all duration-200" data-testid={`card-feature-${index}`}>
              <CardHeader>
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-ai-gradient-start to-ai-accent flex items-center justify-center">
                    <feature.icon className="h-5 w-5 text-white" />
                  </div>
                  {feature.badge && (
                    <Badge variant="secondary" className="text-xs">
                      {feature.badge}
                    </Badge>
                  )}
                </div>
                <CardTitle className="text-lg">{feature.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-sm leading-relaxed">
                  {feature.description}
                </CardDescription>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Background templates showcase */}
        <Card className="overflow-hidden shadow-xl">
          <CardHeader className="text-center pb-4">
            <CardTitle className="text-2xl">Choose from Premium Backgrounds</CardTitle>
            <CardDescription>
              Studio-quality templates designed for e-commerce success
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <img 
              src={backgroundsImage} 
              alt="Collection of professional background templates"
              className="w-full h-auto"
              data-testid="img-background-templates"
            />
          </CardContent>
        </Card>
      </div>
    </section>
  )
}