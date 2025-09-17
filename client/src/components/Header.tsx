import { Button } from "@/components/ui/button"
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Moon, Sun, Wand2, LogOut, User as UserIcon, CreditCard } from "lucide-react"
import { useTheme } from "./ThemeProvider"
import { useAuth } from "@/hooks/useAuth"
import type { User } from "@shared/schema"

export default function Header() {
  const { theme, setTheme } = useTheme()
  const { user, isAuthenticated, isLoading } = useAuth()
  
  const typedUser = user as User | undefined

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
          
          {!isLoading && (
            isAuthenticated ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="flex items-center gap-2" data-testid="button-user-menu">
                    <Avatar className="h-8 w-8">
                      <AvatarImage src={typedUser?.profileImageUrl || undefined} />
                      <AvatarFallback>
                        {typedUser?.firstName?.[0]}{typedUser?.lastName?.[0]}
                      </AvatarFallback>
                    </Avatar>
                    <span className="hidden md:block">
                      {typedUser?.firstName} {typedUser?.lastName}
                    </span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem asChild>
                    <a href="/profile" className="flex items-center gap-2" data-testid="link-profile">
                      <UserIcon className="h-4 w-4" />
                      Profile
                    </a>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <a href="/subscription-billing" className="flex items-center gap-2" data-testid="link-subscription-billing">
                      <CreditCard className="h-4 w-4" />
                      Subscription & Billing
                    </a>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <a href="/api/logout" className="flex items-center gap-2" data-testid="link-logout">
                      <LogOut className="h-4 w-4" />
                      Sign Out
                    </a>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <>
                <Button 
                  variant="outline" 
                  onClick={() => window.location.href = '/api/login'}
                  data-testid="button-sign-in"
                >
                  Sign In
                </Button>
                <Button 
                  className="bg-gradient-to-r from-ai-gradient-start to-ai-gradient-end" 
                  onClick={() => window.location.href = '/api/login'}
                  data-testid="button-get-started"
                >
                  Get Started
                </Button>
              </>
            )
          )}
        </div>
      </div>
    </header>
  )
}