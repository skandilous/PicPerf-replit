import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useState } from "react"
import { Mail, ArrowRight, CheckCircle } from "lucide-react"

export default function EarlyAccessForm() {
  const [email, setEmail] = useState("")
  const [isSubmitted, setIsSubmitted] = useState(false)
  const [isLoading, setIsLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email) return

    setIsLoading(true)
    
    // Simulate API call - todo: remove mock functionality
    setTimeout(() => {
      setIsLoading(false)
      setIsSubmitted(true)
      console.log('Early access signup:', email)
    }, 1500)
  }

  if (isSubmitted) {
    return (
      <Card className="max-w-md mx-auto text-center">
        <CardContent className="pt-6">
          <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-green-100 dark:bg-green-900/20 flex items-center justify-center">
            <CheckCircle className="h-8 w-8 text-green-600" />
          </div>
          <h3 className="text-lg font-semibold mb-2">You're on the list! 🎉</h3>
          <p className="text-sm text-muted-foreground mb-4">
            We'll send you early access and exclusive updates to your inbox.
          </p>
          <Button 
            variant="outline" 
            size="sm"
            onClick={() => {
              setIsSubmitted(false)
              setEmail("")
            }}
            data-testid="button-sign-up-another"
          >
            Sign up another email
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="max-w-md mx-auto">
      <CardHeader className="text-center">
        <div className="w-12 h-12 mx-auto mb-4 rounded-full bg-gradient-to-br from-ai-gradient-start to-ai-accent flex items-center justify-center">
          <Mail className="h-6 w-6 text-white" />
        </div>
        <CardTitle>Get Early Access</CardTitle>
        <CardDescription>
          Be the first to know when we launch and get exclusive early access.
        </CardDescription>
      </CardHeader>
      
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email address</Label>
            <Input
              id="email"
              type="email"
              placeholder="your@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              data-testid="input-email"
            />
          </div>
          
          <Button 
            type="submit" 
            className="w-full bg-gradient-to-r from-ai-gradient-start to-ai-gradient-end"
            disabled={isLoading}
            data-testid="button-join-waitlist"
          >
            {isLoading ? (
              "Joining..."
            ) : (
              <>
                Join Waitlist
                <ArrowRight className="ml-2 h-4 w-4" />
              </>
            )}
          </Button>
          
          <p className="text-xs text-center text-muted-foreground">
            No spam, unsubscribe anytime. We respect your privacy.
          </p>
        </form>
      </CardContent>
    </Card>
  )
}