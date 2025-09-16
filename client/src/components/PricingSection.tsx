import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Check, Zap, Crown, Rocket } from "lucide-react"
import { Link } from "wouter"

export default function PricingSection() {
  const plans = [
    {
      name: "Free",
      price: "$0",
      period: "forever",
      description: "Perfect for trying out PicPerf.ai",
      icon: Zap,
      features: [
        "3-5 free edits per month",
        "Watermarked export",
        "Basic enhancement tools",
        "Email collection & trust building",
        "Community support"
      ],
      cta: "Start Free",
      popular: false
    },
    {
      name: "Starter",
      price: "$15",
      period: "month",
      description: "Designed for small Etsy & Shopify sellers",
      icon: Crown,
      features: [
        "50-100 image edits per month",
        "Background replacement & enhancement",
        "Professional templates",
        "High-quality exports",
        "Email support",
        "Remove watermarks"
      ],
      cta: "Start Starter Plan",
      popular: true
    },
    {
      name: "Pro",
      price: "$49",
      period: "month",
      description: "Target Amazon sellers & small agencies",
      icon: Rocket,
      features: [
        "500-1,000 images per month",
        "Batch editing capabilities",
        "Custom backgrounds & brand presets",
        "Priority processing",
        "Advanced AI tools",
        "Dedicated support",
        "Analytics dashboard"
      ],
      cta: "Start Pro Plan",
      popular: false
    }
  ]

  return (
    <section id="pricing" className="py-20 lg:py-32">
      <div className="container max-w-6xl mx-auto px-6">
        <div className="text-center mb-16">
          <h2 className="text-3xl lg:text-5xl font-bold mb-4">
            Simple, transparent{" "}
            <span className="bg-gradient-to-r from-ai-gradient-start to-ai-accent bg-clip-text text-transparent">
              pricing
            </span>
          </h2>
          <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
            Choose the perfect plan for your business. No hidden fees, cancel anytime.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-8 mb-12">
          {plans.map((plan, index) => (
            <Card 
              key={index} 
              className={`relative hover-elevate transition-all duration-200 ${
                plan.popular ? 'border-ai-accent shadow-lg scale-105' : ''
              }`}
              data-testid={`card-plan-${plan.name.toLowerCase()}`}
            >
              {plan.popular && (
                <div className="absolute -top-3 left-1/2 transform -translate-x-1/2">
                  <Badge className="bg-gradient-to-r from-ai-gradient-start to-ai-accent text-white">
                    Most Popular
                  </Badge>
                </div>
              )}
              
              <CardHeader className="text-center pb-4">
                <div className="w-12 h-12 mx-auto rounded-full bg-gradient-to-br from-ai-gradient-start to-ai-accent flex items-center justify-center mb-4">
                  <plan.icon className="h-6 w-6 text-white" />
                </div>
                <CardTitle className="text-2xl">{plan.name}</CardTitle>
                <div className="space-y-2">
                  <div className="text-4xl font-bold">
                    {plan.price}
                    <span className="text-lg font-normal text-muted-foreground">/{plan.period}</span>
                  </div>
                  <CardDescription>{plan.description}</CardDescription>
                </div>
              </CardHeader>
              
              <CardContent className="space-y-6">
                <ul className="space-y-3">
                  {plan.features.map((feature, featureIndex) => (
                    <li key={featureIndex} className="flex items-center gap-3 text-sm">
                      <Check className="h-4 w-4 text-green-600 flex-shrink-0" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                
                {plan.name === "Free" ? (
                  <Link href="/process">
                    <Button 
                      className="w-full"
                      variant="outline"
                      size="lg"
                      data-testid={`button-${plan.name.toLowerCase()}`}
                    >
                      {plan.cta}
                    </Button>
                  </Link>
                ) : (
                  <Link href={`/subscribe?plan=${plan.name.toLowerCase()}`}>
                    <Button 
                      className={`w-full ${
                        plan.popular 
                          ? 'bg-gradient-to-r from-ai-gradient-start to-ai-gradient-end' 
                          : ''
                      }`}
                      variant={plan.popular ? "default" : "outline"}
                      size="lg"
                      data-testid={`button-${plan.name.toLowerCase()}`}
                    >
                      {plan.cta}
                    </Button>
                  </Link>
                )}
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="text-center space-y-4">
          <p className="text-sm text-muted-foreground">
            All plans include 14-day free trial • No setup fees • Cancel anytime
          </p>
          <div className="flex items-center justify-center gap-8 text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <div className="h-2 w-2 rounded-full bg-green-500"></div>
              <span>SSL Encrypted</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-2 w-2 rounded-full bg-green-500"></div>
              <span>GDPR Compliant</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-2 w-2 rounded-full bg-green-500"></div>
              <span>Money Back Guarantee</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}