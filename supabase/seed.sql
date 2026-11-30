-- ==============================================================================
-- seed.sql — InnovativeyoU Starter Catalogue (11 categories, 40 products, 4 kits)
-- ==============================================================================

-- 1. Site Config
insert into public.site_config (key, value) values
  ('store_info', '{"name": "InnovativeyoU", "gstin": "29AABCI0000A1Z5 (Placeholder)", "state": "Karnataka", "support_email": "support@innovativeyou.in", "phone": "+91-80-0000-0000"}'::jsonb),
  ('shipping_rules', '{"free_above_paise": 149900, "standard_fee_paise": 7900, "express_fee_paise": 14900}'::jsonb),
  ('ai_quotas', '{"guest_daily": 5, "free_daily": 25, "premium_daily": 150}'::jsonb),
  ('feature_flags', '{"cod_enabled": false, "ai_intent_search": true}'::jsonb)
on conflict (key) do nothing;

-- 2. Search Synonyms
insert into public.search_synonyms (term, synonyms) values
  ('uno', array['arduino uno', 'atmega328p', 'uno r3']),
  ('dc motor', array['geared motor', 'bo motor', 'johnson motor']),
  ('wifi', array['wi-fi', 'esp32', 'esp8266', 'wireless']),
  ('ultrasonic', array['hc-sr04', 'distance sensor', 'sonar']),
  ('lipo', array['li-po', 'lithium polymer', 'drone battery']),
  ('motor driver', array['l298n', 'tb6612fng', 'h-bridge', 'esc']),
  ('bluetooth', array['hc-05', 'ble', 'esp32'])
on conflict (term) do nothing;

-- 3. Sample Coupon
insert into public.coupons (code, discount_type, discount_value, min_order_paise, max_discount_paise, is_active) values
  ('MAKER10', 'percent', 10, 50000, 30000, true),
  ('FIRST100', 'flat_paise', 10000, 99900, 10000, true)
on conflict (code) do nothing;

-- 4. Categories (11)
insert into public.categories (name, slug, description, sort_order) values
  ('Microcontrollers', 'microcontrollers', 'Arduino, ESP32, Raspberry Pi, and STM32 development boards.', 1),
  ('Sensors', 'sensors', 'Ultrasonic, IMU, gas, temperature, IR, and environmental sensors.', 2),
  ('Motors', 'motors', 'BO geared motors, N20 micro metal motors, servos, and BLDC motors.', 3),
  ('Motor Drivers & Controllers', 'motor-drivers', 'H-bridge drivers, MOSFET boards, and brushless ESCs.', 4),
  ('Batteries, Chargers & Power', 'batteries-power', 'Li-Ion 18650, LiPo packs, BMS, buck converters, and chargers.', 5),
  ('Wires, Connectors & Switches', 'wires-connectors', 'Jumper wires, XT60, JST connectors, and toggle switches.', 6),
  ('Drone Parts', 'drone-parts', 'Frames, propellers, flight controllers, and brushless combos.', 7),
  ('Communication Modules', 'communication', 'Wi-Fi, Bluetooth, GPS, LoRa, and NRF24L01 RF modules.', 8),
  ('Robotics & Mechanical Parts', 'robotics-mechanical', 'Chassis plates, wheels, caster wheels, brackets, and couplings.', 9),
  ('PCB & Prototyping', 'pcb-prototyping', 'Breadboards, perfboards, level shifters, and header strips.', 10),
  ('Tools, Testing & Soldering', 'tools-soldering', 'Soldering irons, multimeters, logic analyzers, and wire strippers.', 11)
on conflict (slug) do nothing;

-- 5. Products (40 realistic starter products)
with cats as (select id, slug from public.categories)
insert into public.products (sku, name, slug, brand, short_description, description, category_id, price_paise, mrp_paise, gst_rate, stock_qty, tags, applications)
values
-- Microcontrollers (5)
('IYOU-MCU-001', 'Arduino Uno R3 (ATmega328P DIP)', 'arduino-uno-r3', 'Arduino Compatible', 'Classic 5V 16MHz microcontroller board with USB-B cable.', 'Ideal for beginners, robotics clubs, and 5V sensor prototyping. Features 14 digital I/O pins (6 PWM) and 6 analog inputs.', (select id from cats where slug='microcontrollers'), 49900, 64900, 18, 45, array['arduino','uno','atmega328p','5v','beginner'], array['Line follower','Home automation','STEM lab']),
('IYOU-MCU-002', 'ESP32-WROOM-32 DevKit V1 (30-Pin)', 'esp32-devkit-v1', 'Espressif', 'Dual-core 240MHz Wi-Fi + Bluetooth BLE microcontroller (3.3V logic).', 'Feature-packed IoT development board with Wi-Fi, Bluetooth Classic/BLE, 12-bit ADC, SPI, I2C, and UART. 3.3V GPIO logic.', (select id from cats where slug='microcontrollers'), 42900, 54900, 18, 60, array['esp32','wifi','bluetooth','iot','3.3v'], array['IoT dashboard','Smart home','Wi-Fi robot']),
('IYOU-MCU-003', 'Arduino Nano V3.0 (Type-C)', 'arduino-nano-v3-type-c', 'Arduino Compatible', 'Compact breadboard-friendly 5V ATmega328P board with USB Type-C.', 'Same ATmega328P core as Uno in a compact 45x18mm form factor for tight robot chassis.', (select id from cats where slug='microcontrollers'), 34900, 44900, 18, 52, array['arduino','nano','5v','compact','type-c'], array['Wearables','Mini robot','Sensor node']),
('IYOU-MCU-004', 'Raspberry Pi Pico W (RP2040 + Wi-Fi)', 'raspberry-pi-pico-w', 'Raspberry Pi', 'Dual-core Arm Cortex-M0+ with onboard 2.4GHz Wi-Fi and MicroPython support.', 'Programmable in C/C++ and MicroPython. Features programmable I/O (PIO) state machines and 3.3V logic.', (select id from cats where slug='microcontrollers'), 64900, 74900, 18, 30, array['rp2040','pico','wifi','micropython','3.3v'], array['IoT sensor','USB HID','Edge controller']),
('IYOU-MCU-005', 'ESP8266 NodeMCU V3 CH340', 'esp8266-nodemcu-v3', 'Ai-Thinker', 'Budget-friendly Wi-Fi microcontroller for simple IoT nodes.', 'Single-core 80MHz Wi-Fi SoC with USB-UART bridge. 3.3V logic.', (select id from cats where slug='microcontrollers'), 26900, 34900, 18, 40, array['esp8266','nodemcu','wifi','iot'], array['Weather station','Relay control']),

-- Sensors (6)
('IYOU-SEN-001', 'HC-SR04 Ultrasonic Distance Sensor', 'hc-sr04-ultrasonic-sensor', 'Generic', 'Non-contact 2cm to 400cm ultrasonic ranging module (5V).', 'Widely used for obstacle-avoiding robots and water-level monitoring. Requires 5V VCC and Trig/Echo digital pins.', (select id from cats where slug='sensors'), 8900, 12900, 18, 120, array['ultrasonic','hc-sr04','distance','sonar','obstacle'], array['Obstacle-avoiding robot','Parking sensor']),
('IYOU-SEN-002', 'IR Obstacle Avoidance Sensor Module', 'ir-obstacle-sensor', 'Generic', 'Digital infrared proximity sensor with potentiometer threshold.', 'Outputs active-low digital signal when an obstacle or line is detected. Works on 3.3V to 5V.', (select id from cats where slug='sensors'), 4900, 7900, 18, 150, array['ir','infrared','line','obstacle','proximity'], array['Line-following robot','Object counter']),
('IYOU-SEN-003', 'DHT22 (AM2302) Digital Temp & Humidity Sensor', 'dht22-temp-humidity-sensor', 'Aosong', 'High-accuracy temperature and relative humidity sensor (3.3V–5V).', 'Measures -40 to 80°C and 0–100% RH over a single-wire digital protocol.', (select id from cats where slug='sensors'), 24900, 32900, 18, 55, array['dht22','temperature','humidity','weather','iot'], array['Greenhouse monitor','Smart thermostat']),
('IYOU-SEN-004', 'MPU-6050 6-Axis Gyro + Accelerometer (GY-521)', 'mpu6050-6axis-imu', 'InvenSense', 'I2C 3-axis gyroscope and 3-axis accelerometer with onboard 3.3V regulator.', 'Essential for self-balancing robots, gesture control, and flight telemetry.', (select id from cats where slug='sensors'), 17900, 24900, 18, 65, array['mpu6050','imu','gyro','accelerometer','i2c'], array['Self-balancing bot','Drone telemetry']),
('IYOU-SEN-005', 'MQ-2 Flammable Gas & Smoke Sensor Module', 'mq2-gas-smoke-sensor', 'Hanwei', 'Detects LPG, propane, methane, hydrogen, and smoke (5V heater).', 'Provides both analog output and comparator digital output. Requires 5V supply for internal heater.', (select id from cats where slug='sensors'), 14900, 19900, 18, 48, array['mq2','gas','smoke','lpg','safety'], array['Gas leak alarm','Air quality monitor']),
('IYOU-SEN-006', 'BME280 Pressure, Temp & Humidity Sensor', 'bme280-environmental-sensor', 'Bosch', 'Precision I2C/SPI barometric pressure, temperature, and humidity sensor (3.3V).', 'Low-power 3.3V sensor ideal for altitude estimation and weather stations.', (select id from cats where slug='sensors'), 39900, 49900, 18, 25, array['bme280','pressure','altitude','i2c','3.3v'], array['Drone altimeter','Weather station']),

-- Motors (4)
('IYOU-MOT-001', 'BO Geared DC Motor 150 RPM (Dual Shaft)', 'bo-geared-motor-150rpm', 'Generic', 'Lightweight plastic-geared 3–12V DC motor for small robotics.', 'Standard yellow BO motor for 2WD and 4WD educational robot chassis.', (select id from cats where slug='motors'), 7900, 11900, 18, 140, array['bo motor','dc motor','geared motor','robot'], array['2WD robot','Line follower']),
('IYOU-MOT-002', 'SG90 9g Micro Servo Motor', 'sg90-micro-servo', 'TowerPro Compatible', '180-degree PWM micro servo motor (4.8V–6V).', 'Compact 9g servo for ultrasonic panning mounts, grippers, and RC control.', (select id from cats where slug='motors'), 11900, 15900, 18, 110, array['sg90','servo','pwm','actuator'], array['Ultrasonic pan','Robotic gripper']),
('IYOU-MOT-003', 'N20 Micro Metal Gear Motor 6V 300 RPM', 'n20-micro-metal-motor-300rpm', 'Generic', 'High-torque miniature metal gearmotor for compact competition bots.', 'Durable metal gearbox with 3mm D-shaft, ideal for fast line followers.', (select id from cats where slug='motors'), 29900, 39900, 18, 42, array['n20','metal gear','dc motor','high torque'], array['Fast line follower','Micromouse']),
('IYOU-MOT-004', 'MG995 High-Torque Metal Gear Servo', 'mg995-metal-servo', 'TowerPro Compatible', 'Standard-size metal-gear servo with up to 10 kg-cm stall torque.', 'Requires dedicated 5V–6V high-current supply (do not power from MCU 5V pin).', (select id from cats where slug='motors'), 34900, 44900, 18, 36, array['mg995','servo','metal gear','robotic arm'], array['Robotic arm','Steering']),

-- Motor Drivers (4)
('IYOU-DRV-001', 'L298N Dual H-Bridge Motor Driver Module', 'l298n-motor-driver', 'ST Compatible', 'Classic dual DC / stepper motor driver up to 2A per channel.', 'Handles 5V–35V motor supply with onboard 5V regulator (remove jumper above 12V).', (select id from cats where slug='motor-drivers'), 16900, 22900, 18, 85, array['l298n','motor driver','h-bridge','dc motor'], array['2WD robot','4WD rover']),
('IYOU-DRV-002', 'TB6612FNG Dual DC Motor Driver Breakout', 'tb6612fng-motor-driver', 'Toshiba', 'High-efficiency MOSFET dual motor driver (1.2A continuous, 3.2A peak).', 'Low voltage drop compared to L298N; supports 2.7V–5.5V logic (works with 3.3V ESP32).', (select id from cats where slug='motor-drivers'), 24900, 32900, 18, 44, array['tb6612fng','mosfet','motor driver','3.3v'], array['ESP32 robot','Micromouse']),
('IYOU-DRV-003', 'A4988 Stepper Motor Driver with Heatsink', 'a4988-stepper-driver', 'Allegro', 'Microstepping bipolar stepper driver up to 2A per coil.', 'Supports full, half, 1/4, 1/8, and 1/16 step modes for CNC and 3D printers.', (select id from cats where slug='motor-drivers'), 13900, 18900, 18, 50, array['a4988','stepper','cnc','3d printer'], array['CNC plotter','Camera slider']),
('IYOU-DRV-004', '30A Brushless ESC with 5V 2A BEC', '30a-bldc-esc-bec', 'SimonK', 'Electronic speed controller for 2S–3S LiPo brushless drone motors.', 'Includes built-in 5V 2A linear BEC to power receiver or flight controller.', (select id from cats where slug='motor-drivers'), 54900, 69900, 18, 28, array['esc','30a','bldc','drone','bec'], array['Quadcopter','RC plane']),

-- Batteries & Power (5)
('IYOU-PWR-001', '18650 Li-Ion Cell 3.7V 2600mAh (Button Top)', '18650-liion-2600mah', 'INR18650', 'Rechargeable 3.7V lithium-ion cell for portable robotics.', 'Always use with a proper BMS/protection board and Li-Ion charger.', (select id from cats where slug='batteries-power'), 24900, 31900, 18, 80, array['18650','battery','li-ion','3.7v'], array['Robot power','IoT portable']),
('IYOU-PWR-002', '2S 18650 Battery Holder with Leads', '2s-18650-battery-holder', 'Generic', 'Series 7.4V (8.4V full) dual 18650 holder with red/black wire leads.', 'Convenient power pack holder for L298N and robot chassis.', (select id from cats where slug='batteries-power'), 6900, 9900, 18, 95, array['18650','holder','7.4v','2s'], array['Robot power']),
('IYOU-PWR-003', 'TP4056 1A Li-Ion Charger Module with Protection (Type-C)', 'tp4056-type-c-charger', 'Generic', '5V USB Type-C single-cell Li-Ion charger with DW01A over-discharge protection.', 'Charges 1S 3.7V Li-Ion/LiPo cells safely at 1A default.', (select id from cats where slug='batteries-power'), 4900, 7900, 18, 130, array['tp4056','charger','type-c','18650','bms'], array['Portable IoT','Solar node']),
('IYOU-PWR-004', 'LM2596 DC-DC Buck Converter (Adjustable)', 'lm2596-buck-converter', 'TI Compatible', 'Step-down voltage regulator (4V–35V input to 1.25V–30V output, up to 2A).', 'Essential for stepping down 12V/7.4V batteries to clean 5V for servos or MCUs.', (select id from cats where slug='batteries-power'), 8900, 12900, 18, 90, array['lm2596','buck','step down','5v','regulator'], array['Servo power','Battery regulation']),
('IYOU-PWR-005', '3S 11.1V 2200mAh 25C LiPo Battery Pack (XT60)', '3s-2200mah-lipo-xt60', 'Generic', 'High-discharge 3S LiPo battery for quadcopters and high-power rovers.', 'Requires dedicated LiPo balance charger. Never over-discharge below 3.3V/cell.', (select id from cats where slug='batteries-power'), 149900, 189900, 18, 18, array['lipo','3s','11.1v','2200mah','xt60','drone'], array['Quadcopter','High-power rover']),

-- Wires, Connectors & Switches (3)
('IYOU-WIR-001', 'Jumper Wire Combo (120 pcs: M-M, M-F, F-F)', 'jumper-wire-combo-120', 'Generic', '40x Male-Male, 40x Male-Female, 40x Female-Female 20cm dupont cables.', 'Color-coded ribbon cables for breadboard and module prototyping.', (select id from cats where slug='wires-connectors'), 12900, 17900, 18, 160, array['jumper','dupont','wires','breadboard'], array['Prototyping','All projects']),
('IYOU-WIR-002', 'XT60 Male + Female Connector Pair (2 Pairs)', 'xt60-connector-pair', 'Amass', 'High-current gold-plated bullet connectors rated up to 60A continuous.', 'Standard power connector for LiPo batteries and ESC power distribution.', (select id from cats where slug='wires-connectors'), 11900, 15900, 18, 70, array['xt60','connector','lipo','high current'], array['Drones','Power leads']),
('IYOU-WIR-003', 'SPST Rocker Power Switch (6A 250V, Pack of 5)', 'spst-rocker-switch-5pk', 'Generic', 'Panel-mount ON/OFF rocker switch for robot battery cut-off.', 'Cleanly isolates battery power during assembly and testing.', (select id from cats where slug='wires-connectors'), 7900, 10900, 18, 85, array['switch','rocker','power'], array['Robot chassis','Enclosures']),

-- Drone Parts (3)
('IYOU-DRN-001', 'A2212 1000KV Brushless Outrunner Motor with Mount', 'a2212-1000kv-bldc', 'Generic', 'Classic 1000KV brushless motor for 450-size quadcopters (2S–3S LiPo).', 'Includes cross mount and prop adapter. Pair with 30A ESC and 1045 props.', (select id from cats where slug='drone-parts'), 59900, 74900, 18, 32, array['a2212','1000kv','bldc','drone motor'], array['F450 Quadcopter','RC Plane']),
('IYOU-DRN-002', '1045 Propellers (2x CW + 2x CCW)', '1045-propellers-set', 'Generic', '10x4.5 inch ABS balanced propellers with adapter rings.', 'Matched clockwise and counter-clockwise set for 450-frame drones.', (select id from cats where slug='drone-parts'), 14900, 19900, 18, 50, array['1045','propeller','drone','cw','ccw'], array['F450 Quadcopter']),
('IYOU-DRN-003', 'F450 Quadcopter Frame with Integrated PCB', 'f450-quadcopter-frame', 'Generic', '450mm glass-fiber + nylon quadcopter frame with solderable power distribution board.', 'Sturdy beginner-friendly drone frame with high-visibility arms.', (select id from cats where slug='drone-parts'), 119900, 149900, 18, 16, array['f450','frame','quadcopter','drone','pdb'], array['F450 Quadcopter']),

-- Communication Modules (3)
('IYOU-COM-001', 'HC-05 Bluetooth Serial Transceiver Module', 'hc05-bluetooth-module', 'Generic', 'Classic SPP Bluetooth 2.0 UART module (5V VCC, 3.3V RX/TX logic).', 'Use a voltage divider on RX when connecting to 5V Arduino TX.', (select id from cats where slug='communication'), 24900, 32900, 18, 55, array['hc-05','bluetooth','uart','wireless'], array['Phone-controlled car','Serial telemetry']),
('IYOU-COM-002', 'NEO-6M GPS Module with Ceramic Antenna', 'neo6m-gps-module', 'u-blox', 'UART GPS receiver with EEPROM and backup battery (3.3V–5V).', 'Provides NMEA latitude, longitude, speed, and UTC time.', (select id from cats where slug='communication'), 49900, 64900, 18, 28, array['gps','neo-6m','uart','navigation'], array['Drone GPS','Asset tracker']),
('IYOU-COM-003', 'NRF24L01+ 2.4GHz Wireless Transceiver Module', 'nrf24l01-rf-module', 'Nordic', 'Low-power SPI 2.4GHz transceiver (3.3V VCC strictly — do not connect to 5V!).', 'Great for custom RC transmitters and multi-node sensor networks.', (select id from cats where slug='communication'), 11900, 16900, 18, 75, array['nrf24l01','rf','spi','2.4ghz','3.3v'], array['RC controller','Mesh telemetry']),

-- Robotics & Mechanical (3)
('IYOU-ROB-001', '2WD Acrylic Smart Robot Car Chassis Kit', '2wd-robot-chassis-kit', 'Generic', 'Laser-cut acrylic chassis with 2x BO motors, 2x wheels, caster, and fasteners.', 'Ready-to-assemble base for obstacle-avoiding and line-following bots.', (select id from cats where slug='robotics-mechanical'), 39900, 54900, 18, 40, array['2wd','chassis','robot','wheels','caster'], array['Obstacle-avoiding robot','Line follower']),
('IYOU-ROB-002', '65mm Rubber Robot Wheel (Pair)', '65mm-robot-wheel-pair', 'Generic', 'High-grip rubber tire wheels compatible with standard BO motor shafts.', 'Provides better traction on smooth tiles and competition tracks.', (select id from cats where slug='robotics-mechanical'), 9900, 13900, 18, 90, array['wheel','65mm','bo motor','tire'], array['2WD robot','4WD rover']),
('IYOU-ROB-003', 'HC-SR04 Ultrasonic Sensor Mounting Bracket', 'hcsr04-mounting-bracket', 'Generic', 'Acrylic L-bracket for mounting HC-SR04 cleanly onto a chassis or servo.', 'Keeps the ultrasonic transducer level for accurate distance readings.', (select id from cats where slug='robotics-mechanical'), 3900, 5900, 18, 100, array['bracket','hc-sr04','mount'], array['Obstacle-avoiding robot']),

-- PCB & Prototyping (2)
('IYOU-PCB-001', '830-Point Solderless Breadboard (MB-102)', '830-point-breadboard', 'Generic', 'Full-size 830 tie-point breadboard with dual power rails.', 'Accepts standard 2.54mm pitch DIP ICs, ESP32s, and jumper wires.', (select id from cats where slug='pcb-prototyping'), 11900, 15900, 18, 110, array['breadboard','830','prototyping'], array['All projects']),
('IYOU-PCB-002', '4-Channel Bi-Directional I2C Logic Level Shifter (3.3V <-> 5V)', '4ch-logic-level-shifter', 'BSS138', 'Safely interfaces 3.3V MCUs (ESP32/Pico) with 5V sensors (HC-SR04/5V I2C).', 'Prevents 5V signals from damaging 3.3V GPIO pins.', (select id from cats where slug='pcb-prototyping'), 5900, 8900, 18, 95, array['level shifter','3.3v','5v','i2c','protection'], array['ESP32 + 5V sensors']),

-- Tools & Soldering (2)
('IYOU-TOL-001', '60W Temperature-Controlled Soldering Iron Kit', '60w-soldering-iron-kit', 'Generic', 'Adjustable 200–450°C soldering iron with stand, solder wire, and 5 tips.', 'Essential bench tool for headers, XT60 connectors, and perfboard builds.', (select id from cats where slug='tools-soldering'), 69900, 89900, 18, 24, array['soldering','iron','60w','tools'], array['Electronics workbench']),
('IYOU-TOL-002', 'Digital Multimeter (AC/DC Voltage, Current, Continuity)', 'digital-multimeter-basic', 'Generic', 'Pocket multimeter with continuity buzzer, diode test, and 10A DC range.', 'Verify battery voltage, polarity, and short circuits before powering any board.', (select id from cats where slug='tools-soldering'), 39900, 49900, 18, 35, array['multimeter','testing','continuity','voltage'], array['Troubleshooting','Safety check'])
on conflict (sku) do nothing;

-- 6. Product Electrical Data (powers the Compatibility Checker!)
insert into public.product_electrical (
  product_id, component_role, operating_voltage_min, operating_voltage_max, logic_level_v,
  max_current_ma, typical_current_ma, stall_current_ma, supply_max_current_ma,
  interfaces, pins_required, gpio_count, i2c_addresses, requires_flyback_diode, notes, verification_status
)
select p.id, v.role, v.vmin, v.vmax, v.logic, v.imax, v.ityp, v.istall, v.isup, v.ifaces, v.pins, v.gpios, v.i2c, v.flyback, v.notes, v.verif
from (values
  ('arduino-uno-r3', 'mcu', 7.0, 12.0, 5.0, 500, 50, null, 500, array['GPIO','PWM','I2C','SPI','UART','ADC'], 0, 20, array[]::text[], false, '5V logic; 5V pin max ~500mA via USB or ~800mA via barrel jack.', 'verified'),
  ('esp32-devkit-v1', 'mcu', 4.75, 5.25, 3.3, 500, 160, null, 500, array['GPIO','PWM','I2C','SPI','UART','ADC','WIFI','BLE'], 0, 22, array[]::text[], false, '3.3V logic ONLY; GPIO pins are NOT 5V tolerant. Peak Wi-Fi TX up to 350mA.', 'verified'),
  ('arduino-nano-v3-type-c', 'mcu', 7.0, 12.0, 5.0, 450, 35, null, 450, array['GPIO','PWM','I2C','SPI','UART','ADC'], 0, 20, array[]::text[], false, '5V logic; compact ATmega328P.', 'verified'),
  ('raspberry-pi-pico-w', 'mcu', 1.8, 5.5, 3.3, 300, 90, null, 300, array['GPIO','PWM','I2C','SPI','UART','ADC','WIFI'], 0, 26, array[]::text[], false, '3.3V logic ONLY; 3V3_OUT max 300mA.', 'verified'),
  ('esp8266-nodemcu-v3', 'mcu', 4.5, 5.5, 3.3, 350, 80, null, 300, array['GPIO','PWM','I2C','SPI','UART','WIFI'], 0, 11, array[]::text[], false, '3.3V logic ONLY; single 3.3V ADC.', 'verified'),
  ('hc-sr04-ultrasonic-sensor', 'sensor', 4.5, 5.5, 5.0, 15, 15, null, null, array['GPIO'], 2, null, array[]::text[], false, 'Requires 5V VCC and 5V Echo divider when used with 3.3V MCUs.', 'verified'),
  ('ir-obstacle-sensor', 'sensor', 3.3, 5.0, 3.3, 25, 20, null, null, array['GPIO'], 1, null, array[]::text[], false, 'Works at both 3.3V and 5V.', 'verified'),
  ('dht22-temp-humidity-sensor', 'sensor', 3.3, 5.5, 3.3, 2.5, 1.5, null, null, array['GPIO'], 1, null, array[]::text[], false, 'Single-wire digital; 10k pull-up included on breakout.', 'verified'),
  ('mpu6050-6axis-imu', 'sensor', 3.3, 5.0, 3.3, 5, 3.8, null, null, array['I2C'], 2, null, array['0x68','0x69'], false, 'Onboard 3.3V LDO; I2C lines at 3.3V.', 'verified'),
  ('mq2-gas-smoke-sensor', 'sensor', 4.8, 5.2, 5.0, 180, 150, null, null, array['ADC','GPIO'], 1, null, array[]::text[], false, 'Internal heater draws ~150mA at 5V; AO can reach 5V.', 'verified'),
  ('bme280-environmental-sensor', 'sensor', 1.8, 3.6, 3.3, 1, 0.7, null, null, array['I2C','SPI'], 2, null, array['0x76','0x77'], false, 'Strictly 3.3V unless module has onboard level shifter.', 'verified'),
  ('bo-geared-motor-150rpm', 'motor', 3.0, 12.0, null, 250, 150, 800, null, array['MOTOR_DC'], 0, null, array[]::text[], true, 'Inductive load; requires motor driver (never drive directly from MCU GPIO).', 'unverified'),
  ('sg90-micro-servo', 'actuator', 4.8, 6.0, 3.3, 550, 220, 650, null, array['PWM'], 1, null, array[]::text[], false, 'Stall current ~650mA; use external 5V supply if driving multiple servos.', 'unverified'),
  ('n20-micro-metal-motor-300rpm', 'motor', 3.0, 9.0, null, 450, 180, 1200, null, array['MOTOR_DC'], 0, null, array[]::text[], true, 'Requires motor driver.', 'unverified'),
  ('mg995-metal-servo', 'actuator', 4.8, 7.2, 3.3, 1200, 500, 1500, null, array['PWM'], 1, null, array[]::text[], false, 'High stall current! Must use dedicated external 5V-6V buck/battery.', 'unverified'),
  ('l298n-motor-driver', 'motor_driver', 5.0, 35.0, 5.0, 2000, 100, null, 2000, array['GPIO','PWM','MOTOR_DC'], 6, null, array[]::text[], false, 'Built-in flyback diodes. ~2V voltage drop. Onboard 5V LDO (up to 500mA).', 'verified'),
  ('tb6612fng-motor-driver', 'motor_driver', 2.7, 13.5, 3.3, 1200, 20, null, 1200, array['GPIO','PWM','MOTOR_DC'], 6, null, array[]::text[], false, 'Logic 2.7-5.5V; continuous 1.2A/ch, peak 3.2A.', 'verified'),
  ('18650-liion-2600mah', 'battery', 3.0, 4.2, null, null, null, null, 5000, array['POWER'], 0, null, array[]::text[], false, 'Single cell 3.7V nominal. Use BMS/TP4056.', 'verified'),
  ('3s-2200mah-lipo-xt60', 'battery', 9.9, 12.6, null, null, null, null, 55000, array['POWER'], 0, null, array[]::text[], false, '3S LiPo 11.1V nominal, 12.6V max. High discharge current.', 'verified'),
  ('lm2596-buck-converter', 'power_supply', 4.0, 35.0, null, null, null, null, 2000, array['POWER'], 0, null, array[]::text[], false, 'Adjustable step-down regulator; 2A continuous (3A with heatsink).', 'verified'),
  ('hc05-bluetooth-module', 'comm', 3.6, 6.0, 3.3, 40, 30, null, null, array['UART'], 2, null, array[]::text[], false, 'UART RX is 3.3V logic; use resistor divider from 5V Arduino TX.', 'verified'),
  ('neo6m-gps-module', 'comm', 3.3, 5.0, 3.3, 67, 45, null, null, array['UART'], 2, null, array[]::text[], false, 'UART TX/RX at 3.3V.', 'verified'),
  ('nrf24l01-rf-module', 'comm', 1.9, 3.6, 3.3, 14, 12, null, null, array['SPI'], 5, null, array[]::text[], false, 'VCC MUST be 3.3V (never 5V!). SPI pins are 5V tolerant.', 'verified'),
  ('4ch-logic-level-shifter', 'passive', 1.8, 5.5, 3.3, 50, 1, null, null, array['I2C','GPIO'], 0, null, array[]::text[], false, 'Bridges 3.3V and 5V logic domains safely.', 'verified')
) as v(slug, role, vmin, vmax, logic, imax, ityp, istall, isup, ifaces, pins, gpios, i2c, flyback, notes, verif)
join public.products p on p.slug = v.slug
on conflict (product_id) do nothing;

-- 7. Product Specs (sample verified/unverified specs)
insert into public.product_specs (product_id, key, value, unit, verification_status)
select p.id, s.k, s.val, s.unit, s.verif
from (values
  ('arduino-uno-r3', 'Microcontroller', 'ATmega328P', null, 'verified'),
  ('arduino-uno-r3', 'Operating Voltage', '5', 'V', 'verified'),
  ('arduino-uno-r3', 'Clock Speed', '16', 'MHz', 'verified'),
  ('esp32-devkit-v1', 'SoC', 'ESP32-WROOM-32', null, 'verified'),
  ('esp32-devkit-v1', 'Logic Level', '3.3', 'V', 'verified'),
  ('esp32-devkit-v1', 'Flash Memory', '4', 'MB', 'verified'),
  ('hc-sr04-ultrasonic-sensor', 'Measuring Range', '2 - 400', 'cm', 'verified'),
  ('hc-sr04-ultrasonic-sensor', 'Operating Voltage', '5', 'V', 'verified'),
  ('bo-geared-motor-150rpm', 'No-load Speed (at 6V)', '150', 'RPM', 'unverified'),
  ('l298n-motor-driver', 'Max Motor Voltage', '35', 'V', 'verified'),
  ('l298n-motor-driver', 'Max Current per Channel', '2', 'A', 'verified')
) as s(slug, k, val, unit, verif)
join public.products p on p.slug = s.slug;

-- 8. Product Relations
insert into public.product_relations (product_id, related_product_id, relation)
select p1.id, p2.id, r.rel
from (values
  ('esp32-devkit-v1', '4ch-logic-level-shifter', 'accessory'),
  ('esp32-devkit-v1', 'hc-sr04-ultrasonic-sensor', 'compatible_with'),
  ('esp32-devkit-v1', 'tb6612fng-motor-driver', 'compatible_with'),
  ('arduino-uno-r3', 'l298n-motor-driver', 'compatible_with'),
  ('arduino-uno-r3', 'hc-sr04-ultrasonic-sensor', 'compatible_with'),
  ('l298n-motor-driver', 'tb6612fng-motor-driver', 'alternative'),
  ('bo-geared-motor-150rpm', 'n20-micro-metal-motor-300rpm', 'alternative'),
  ('18650-liion-2600mah', 'tp4056-type-c-charger', 'accessory')
) as r(s1, s2, rel)
join public.products p1 on p1.slug = r.s1
join public.products p2 on p2.slug = r.s2
on conflict do nothing;

-- 9. Kits (4 starter kits)
insert into public.kits (name, slug, description, difficulty, level, discount_percent, is_active) values
  ('Arduino Beginner Kit', 'arduino-beginner-kit', 'Everything needed to learn digital I/O, PWM, sensors, and servos with Arduino Uno R3.', '1/5', 'beginner', 12.00, true),
  ('ESP32 IoT Starter Kit', 'esp32-iot-kit', 'Build Wi-Fi & BLE smart sensors with ESP32, DHT22, BME280, and level shifting.', '2/5', 'beginner', 12.00, true),
  ('Obstacle-Avoiding Robot Kit', 'obstacle-avoiding-robot-kit', 'Complete 2WD autonomous robot with Arduino Uno, HC-SR04, SG90 pan servo, L298N, and chassis.', '2/5', 'intermediate', 15.00, true),
  ('Line-Following Robot Kit', 'line-following-robot-kit', 'Fast 2WD line-following robot with IR array sensors, BO motors, and swappable motor driver.', '2/5', 'intermediate', 15.00, true)
on conflict (slug) do nothing;

-- Kit Items
insert into public.kit_items (kit_id, product_id, quantity, is_optional, is_swappable, swap_group)
select k.id, p.id, v.qty, v.opt, v.swap, v.grp
from (values
  ('arduino-beginner-kit', 'arduino-uno-r3', 1, false, false, null),
  ('arduino-beginner-kit', '830-point-breadboard', 1, false, false, null),
  ('arduino-beginner-kit', 'jumper-wire-combo-120', 1, false, false, null),
  ('arduino-beginner-kit', 'hc-sr04-ultrasonic-sensor', 1, false, false, null),
  ('arduino-beginner-kit', 'sg90-micro-servo', 1, false, false, null),
  ('arduino-beginner-kit', 'digital-multimeter-basic', 1, true, false, null),

  ('esp32-iot-kit', 'esp32-devkit-v1', 1, false, true, 'mcu'),
  ('esp32-iot-kit', '830-point-breadboard', 1, false, false, null),
  ('esp32-iot-kit', 'jumper-wire-combo-120', 1, false, false, null),
  ('esp32-iot-kit', 'dht22-temp-humidity-sensor', 1, false, false, null),
  ('esp32-iot-kit', '4ch-logic-level-shifter', 1, false, false, null),

  ('obstacle-avoiding-robot-kit', 'arduino-uno-r3', 1, false, true, 'mcu'),
  ('obstacle-avoiding-robot-kit', '2wd-robot-chassis-kit', 1, false, false, null),
  ('obstacle-avoiding-robot-kit', 'l298n-motor-driver', 1, false, true, 'driver'),
  ('obstacle-avoiding-robot-kit', 'hc-sr04-ultrasonic-sensor', 1, false, false, null),
  ('obstacle-avoiding-robot-kit', 'sg90-micro-servo', 1, false, false, null),
  ('obstacle-avoiding-robot-kit', 'hcsr04-mounting-bracket', 1, false, false, null),
  ('obstacle-avoiding-robot-kit', 'jumper-wire-combo-120', 1, false, false, null),
  ('obstacle-avoiding-robot-kit', '2s-18650-battery-holder', 1, false, false, null),
  ('obstacle-avoiding-robot-kit', '18650-liion-2600mah', 2, false, false, null),

  ('line-following-robot-kit', 'arduino-uno-r3', 1, false, true, 'mcu'),
  ('line-following-robot-kit', '2wd-robot-chassis-kit', 1, false, false, null),
  ('line-following-robot-kit', 'l298n-motor-driver', 1, false, true, 'driver'),
  ('line-following-robot-kit', 'ir-obstacle-sensor', 3, false, false, null),
  ('line-following-robot-kit', 'jumper-wire-combo-120', 1, false, false, null),
  ('line-following-robot-kit', '2s-18650-battery-holder', 1, false, false, null),
  ('line-following-robot-kit', '18650-liion-2600mah', 2, false, false, null)
) as v(kit_slug, prod_slug, qty, opt, swap, grp)
join public.kits k on k.slug = v.kit_slug
join public.products p on p.slug = v.prod_slug;
