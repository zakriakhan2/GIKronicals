import serial
import threading

BAUD = 9600
p_fpga = serial.Serial("COM1", BAUD, timeout=0.01)  # Nexys A7 FTDI
p_pic  = serial.Serial("COM6", BAUD, timeout=0.01)  # CH340 -> PIC18F458

def forward(src, dst, label):
    while True:
        data = src.read(64)
        if data:
            dst.write(data)
            print(f"{label}: {data.hex(' ').upper()}")

print("Bridging COM1 (FPGA) <-> COM6 (PIC18) at 9600 baud... Press Ctrl+C to stop.")
threading.Thread(target=forward, args=(p_fpga, p_pic, "FPGA -> PIC "), daemon=True).start()
threading.Thread(target=forward, args=(p_pic, p_fpga, "PIC  -> FPGA"), daemon=True).start()

try:
    while True:
        pass
except KeyboardInterrupt:
    p_fpga.close()
    p_pic.close()