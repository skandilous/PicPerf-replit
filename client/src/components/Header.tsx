import { Button } from "@/components/ui/button"
import { Moon, Sun, Wand2 } from "lucide-react"
import { useTheme } from "./ThemeProvider"

export default function Header() {
  const { theme, setTheme } = useTheme()

  const toggleTheme = () => {
    setTheme(theme === 'light' ? 'dark' : 'light')
  }

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container flex h-16 items-center justify-between max-w-6xl mx-auto px-6">
        <div className="flex items-center gap-2" data-testid="logo">
          <div className="h-8 w-8 rounded-md bg-gradient-to-br from-ai-gradient-start to-ai-gradient-end flex items-center justify-center">
            <Wand2 className="h-4 w-4 text-white" />
          </div>
          <span className="font-bold text-xl">PicPerf.ai</span>
        </div>
        
        <nav className="hidden md:flex items-center gap-6">
          <a href="#features" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors" data-testid="link-features">
            Features
          </a>
          <a href="#pricing" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors" data-testid="link-pricing">
            Pricing
          </a>
          <a href="#examples" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors" data-testid="link-examples">
            Examples
          </a>
        </nav>

        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            data-testid="button-theme-toggle"
          >
            {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </Button>
          <Button variant="outline" data-testid="button-sign-in">
            Sign In
          </Button>
          <Button className="bg-gradient-to-r from-ai-gradient-start to-ai-gradient-end" data-testid="button-get-started">
            Get Started
          </Button>
        </div>
      </div>
    </header>
  )
}