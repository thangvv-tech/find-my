import * as React from 'react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Device } from '@/types';

interface DeleteDeviceModalProps {
    device: Device | null;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onConfirm: (deviceId: string) => void;
}

export function DeleteDeviceModal({
    device,
    open,
    onOpenChange,
    onConfirm,
}: DeleteDeviceModalProps) {
    if (!device) return null;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[425px] bg-zinc-950 border-zinc-800 text-zinc-50">
                <DialogHeader>
                    <DialogTitle className="text-xl">Delete Device</DialogTitle>
                    <DialogDescription className="text-zinc-400 mt-2">
                        Are you sure you want to delete{' '}
                        <span className="font-semibold text-white">{device.name}</span>? This action
                        cannot be undone and will remove all location history.
                    </DialogDescription>
                </DialogHeader>

                <DialogFooter className="mt-6 flex gap-3 sm:justify-end">
                    <Button
                        variant="ghost"
                        onClick={() => onOpenChange(false)}
                        className="text-zinc-400 hover:text-white"
                    >
                        Cancel
                    </Button>
                    <Button
                        variant="destructive"
                        onClick={() => {
                            onConfirm(device.id);
                            onOpenChange(false);
                        }}
                        className="bg-rose-500 hover:bg-rose-600 text-white"
                    >
                        Delete
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
