import serial
import threading
import time

BAUD = 9600
p_fpga = serial.Serial("COM1", BAUD, timeout=0.005, write_timeout=0.1)
p_pic  = serial.Serial("COM6", BAUD, timeout=0.005, write_timeout=0.1)

def forward(src, dst, label):
    while True:
        data = src.read(64)
        if data:
            dst.write(data)
            dst.flush()
            print(f"{label}: {data.hex(' ').upper()}")

print("Bridging COM1 <-> COM6 at 9600 baud...")
threading.Thread(target=forward, args=(p_fpga, p_pic, "FPGA -> PIC "), daemon=True).start()
threading.Thread(target=forward, args=(p_pic, p_fpga, "PIC  -> FPGA"), daemon=True).start()

try:
    while True:
        time.sleep(0.1)  # Prevents 100% CPU spin from starving serial threads
except KeyboardInterrupt:
    p_fpga.close()
    p_pic.close()