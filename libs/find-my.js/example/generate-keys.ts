import { KeyGenerator } from '../src/utils/key-generator';
import { input } from '@inquirer/prompts';
import chalk from 'chalk';

async function main() {
    console.log(chalk.cyan('🚀 FindMy.js Key Generator'));
    console.log(
        chalk.gray(
            'Generates rotating P-224 keys for OpenHaystack compatible trackers (e.g. macless-haystack)\n',
        ),
    );

    const countStr = await input({
        message: 'How many keys do you want to generate?',
        default: '50',
        validate: (value) => {
            const count = parseInt(value, 10);
            if (isNaN(count) || count < 1 || count > 200) {
                return 'Please enter a number between 1 and 200';
            }
            return true;
        },
    });

    const prefix = await input({
        message: 'Enter a prefix name for the output files (leave blank for random)',
    });

    const count = parseInt(countStr, 10);

    console.log(chalk.yellow(`\nGenerating ${count} keys...`));

    try {
        const result = KeyGenerator.generateKeys({
            count,
            prefix: prefix.trim() === '' ? undefined : prefix.trim(),
        });

        console.log(chalk.green('\n✅ Keys generated successfully!'));
        console.log(`Output Directory: ${chalk.blue(result.outputDir)}`);
        console.log(`Files created with prefix: ${chalk.cyan(result.prefix)}`);
        console.log(chalk.gray(' - .keys: For FindMy.js location fetching'));
        console.log(chalk.gray(' - _keyfile: Binary file for ESP32 firmware'));
        console.log(chalk.gray(' - _devices.json: Import into OpenHaystack MacOS App'));
        console.log(chalk.gray(' - _keys.yaml: ESPHome configuration format\n'));
    } catch (e: any) {
        console.log(chalk.red(`\n❌ Error generating keys: ${e.message}`));
    }
}

main();
