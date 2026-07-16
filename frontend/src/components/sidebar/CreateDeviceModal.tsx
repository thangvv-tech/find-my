import * as React from 'react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { KeyRound, Loader2, Plus } from 'lucide-react';
import { THEME } from '@/config/theme';
import { AVAILABLE_ICONS } from '@/lib/icons';

interface CreateDeviceModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onCreate?: (deviceData: { name: string; code: string; icon: string; color: string }) => Promise<void>;
}

export function CreateDeviceModal({ open, onOpenChange, onCreate }: CreateDeviceModalProps) {
    const [prevOpen, setPrevOpen] = React.useState(open);
    const [name, setName] = React.useState('New Tracker');
    const [icon, setIcon] = React.useState('tag');
    const [color, setColor] = React.useState(THEME.colors.deviceDefault);
    const [showCustomColor, setShowCustomColor] = React.useState(false);

    const [isGenerating, setIsGenerating] = React.useState(false);

    // Reset when modal opens
    if (open && !prevOpen) {
        setPrevOpen(true);
        setName('New Tracker');
        setIcon('tag');
        setColor(THEME.colors.deviceDefault);
        setShowCustomColor(false);
        setIsGenerating(false);
    } else if (!open && prevOpen) {
        setPrevOpen(false);
    }

    const handleGenerate = async () => {
        if (!onCreate) return;
        setIsGenerating(true);
        try {
            await onCreate({ name, code: '', icon, color });
            onOpenChange(false);
        } catch (err) {
            console.error('Failed to create device:', err);
            alert('Failed to create device. Check console for details.');
        } finally {
            setIsGenerating(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[425px] bg-paper border-rule text-ink max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="text-ink">Create New Device</DialogTitle>
                    <DialogDescription className="text-zinc-400 mt-2">
                        Generate a new public/private key pair to flash into your ESP32 or nRF52
                        tracker device. Keep the private key safe.
                    </DialogDescription>
                </DialogHeader>

                <div className="py-4">
                    <div className="space-y-6">
                            <div className="grid gap-2">
                                <Label htmlFor="name" className="text-ink-2">
                                    Device Name
                                </Label>
                                <Input
                                    id="name"
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    placeholder="My Tracker"
                                    className="bg-muted border-rule text-ink focus-visible:ring-accent"
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label className="text-ink-2">Icon</Label>
                                <div className="flex flex-wrap gap-2">
                                    {AVAILABLE_ICONS.map((ic) => (
                                        <button
                                            key={ic.id}
                                            onClick={() => setIcon(ic.id)}
                                            disabled={isGenerating}
                                            className={`p-2 rounded-md flex items-center justify-center transition-colors border ${
                                                icon === ic.id
                                                    ? 'bg-paper border-accent text-accent shadow-sm'
                                                    : 'bg-muted border-rule text-muted-foreground hover:bg-paper hover:text-ink hover:border-rule-2'
                                            }`}
                                            title={ic.label}
                                        >
                                            {ic.icon}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="grid gap-3">
                                <Label className="text-ink-2">Theme Color</Label>
                                <div className="flex flex-wrap gap-3 items-center">
                                    {THEME.presets.map((c) => (
                                        <button
                                            key={c}
                                            onClick={() => {
                                                setColor(c);
                                                setShowCustomColor(false);
                                            }}
                                            disabled={isGenerating}
                                            className={`w-6 h-6 rounded-full border-2 transition-transform hover:scale-110 cursor-pointer ${
                                                color === c
                                                    ? 'border-ink scale-110 shadow-md'
                                                    : 'border-transparent hover:border-rule bg-muted'
                                            }`}
                                            style={{ backgroundColor: c }}
                                            title={c}
                                        />
                                    ))}

                                    <div className="h-6 w-px bg-rule mx-1" />

                                    <div
                                        className={`w-8 h-8 rounded-full border-2 transition-all shrink-0 overflow-hidden relative cursor-pointer flex items-center justify-center ${
                                            showCustomColor
                                                ? 'border-ink scale-110'
                                                : 'border-rule hover:border-rule-2 bg-muted'
                                        } ${isGenerating ? 'opacity-50 cursor-not-allowed' : ''}`}
                                        title="Custom Color"
                                        onClick={() => !isGenerating && setShowCustomColor(true)}
                                        style={showCustomColor ? { backgroundColor: color } : {}}
                                    >
                                        {!showCustomColor && (
                                            <Plus size={16} className="text-muted-foreground" />
                                        )}
                                        <input
                                            id="color"
                                            type="color"
                                            value={color}
                                            onChange={(e) => {
                                                setColor(e.target.value);
                                                setShowCustomColor(true);
                                            }}
                                            disabled={isGenerating}
                                            className="absolute inset-0 w-[200%] h-[200%] -translate-x-1/4 -translate-y-1/4 cursor-pointer opacity-0"
                                        />
                                    </div>
                                </div>
                            </div>

                            <Button
                                onClick={handleGenerate}
                                disabled={isGenerating || !name.trim()}
                                className="w-full btn--technical mt-4"
                            >
                                {isGenerating ? (
                                    <>
                                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                        Generating...
                                    </>
                                ) : (
                                    'Generate Device Keys'
                                )}
                            </Button>
                        </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
