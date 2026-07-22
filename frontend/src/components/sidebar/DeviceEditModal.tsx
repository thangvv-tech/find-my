import * as React from 'react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Device } from '@/types';
import { Plus } from 'lucide-react';
import { THEME } from '@/config/theme';
import { AVAILABLE_ICONS } from '@/lib/icons';

interface DeviceEditModalProps {
    device: Device | null;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onSave: (deviceId: string, data: Partial<Device>) => void;
}

export function DeviceEditModal({ device, open, onOpenChange, onSave }: DeviceEditModalProps) {
    const [prevOpen, setPrevOpen] = React.useState(open);
    const [name, setName] = React.useState('');
    const [color, setColor] = React.useState(THEME.colors.deviceDefault);
    const [icon, setIcon] = React.useState('tag');
    const [showCustomColor, setShowCustomColor] = React.useState(false);

    if (open && !prevOpen) {
        setPrevOpen(true);
        if (device) {
            setName(device.name);
            setColor(device.color || THEME.colors.deviceDefault);
            setIcon(device.icon || 'tag');
            setShowCustomColor(!THEME.presets.includes(device.color || THEME.colors.deviceDefault));
        }
    } else if (!open && prevOpen) {
        setPrevOpen(false);
    }

    if (!device) return null;

    const handleSave = () => {
        onSave(device.id, { name, color, icon });
        onOpenChange(false);
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[425px] bg-paper text-ink border-rule">
                <DialogHeader>
                    <DialogTitle className="text-ink">Edit Device</DialogTitle>
                    <DialogDescription className="text-ink-2">
                        Customize how this tracker appears on the map and in your list.
                    </DialogDescription>
                </DialogHeader>

                <div className="grid gap-6 py-4">
                    <div className="grid gap-2">
                        <Label htmlFor="name" className="text-ink-2">
                            Device Name
                        </Label>
                        <Input
                            id="name"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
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
                                    className={`w-8 h-8 rounded-full border-2 transition-transform ${
                                        color === c && !showCustomColor
                                            ? 'border-white scale-110'
                                            : 'border-transparent hover:scale-110'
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
                                }`}
                                title="Custom Color"
                                onClick={() => setShowCustomColor(true)}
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
                                    className="absolute inset-0 w-[200%] h-[200%] -translate-x-1/4 -translate-y-1/4 cursor-pointer opacity-0"
                                />
                            </div>
                        </div>
                    </div>
                </div>

                <DialogFooter>
                    <Button
                        variant="outline"
                        onClick={() => onOpenChange(false)}
                        className="bg-transparent border-rule text-ink-2 hover:bg-muted hover:text-ink"
                    >
                        Cancel
                    </Button>
                    <Button
                        onClick={handleSave}
                        className="btn--technical border-0"
                        style={{ backgroundColor: color }}
                    >
                        Save changes
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
