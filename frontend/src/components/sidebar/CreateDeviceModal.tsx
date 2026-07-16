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
            <DialogContent className="sm:max-w-[425px] bg-zinc-950 border-zinc-800 text-zinc-50 max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="text-xl flex items-center gap-2">
                        <KeyRound size={20} className="text-emerald-500" />
                        Create New Device
                    </DialogTitle>
                    <DialogDescription className="text-zinc-400 mt-2">
                        Generate a new public/private key pair to flash into your ESP32 or nRF52
                        tracker device. Keep the private key safe.
                    </DialogDescription>
                </DialogHeader>

                <div className="py-4">
                    <div className="space-y-6">
                            <div className="grid gap-2">
                                <Label htmlFor="name" className="text-zinc-200">
                                    Device Name
                                </Label>
                                <Input
                                    id="name"
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    className="bg-zinc-900 border-zinc-800 text-zinc-50 focus-visible:ring-zinc-700"
                                    disabled={isGenerating}
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label className="text-zinc-200">Icon</Label>
                                <div className="flex flex-wrap gap-2">
                                    {AVAILABLE_ICONS.map((ic) => (
                                        <button
                                            key={ic.id}
                                            onClick={() => setIcon(ic.id)}
                                            disabled={isGenerating}
                                            className={`p-2 rounded-xl border transition-all ${
                                                icon === ic.id
                                                    ? 'bg-zinc-800 border-zinc-500 text-white'
                                                    : 'bg-zinc-900/50 border-zinc-800 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-300'
                                            } ${isGenerating ? 'opacity-50 cursor-not-allowed' : ''}`}
                                            title={ic.label}
                                        >
                                            {ic.icon}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="grid gap-3">
                                <Label className="text-zinc-200">Theme Color</Label>
                                <div className="flex flex-wrap gap-3 items-center">
                                    {THEME.presets.map((c) => (
                                        <button
                                            key={c}
                                            onClick={() => {
                                                setColor(c);
                                                setShowCustomColor(false);
                                            }}
                                            disabled={isGenerating}
                                            className={`w-8 h-8 rounded-full border-2 transition-transform ${
                                                color === c && !showCustomColor
                                                    ? 'border-white scale-110'
                                                    : 'border-transparent hover:scale-110'
                                            } ${isGenerating ? 'opacity-50 cursor-not-allowed' : ''}`}
                                            style={{ backgroundColor: c }}
                                            title={c}
                                        />
                                    ))}

                                    <div className="h-6 w-px bg-zinc-800 mx-1" />

                                    <div
                                        className={`w-8 h-8 rounded-full border-2 transition-all shrink-0 overflow-hidden relative cursor-pointer flex items-center justify-center ${
                                            showCustomColor
                                                ? 'border-white scale-110'
                                                : 'border-zinc-700 hover:border-zinc-500 bg-zinc-900'
                                        } ${isGenerating ? 'opacity-50 cursor-not-allowed' : ''}`}
                                        title="Custom Color"
                                        onClick={() => !isGenerating && setShowCustomColor(true)}
                                        style={showCustomColor ? { backgroundColor: color } : {}}
                                    >
                                        {!showCustomColor && (
                                            <Plus size={16} className="text-zinc-500" />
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
                                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white mt-4"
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
