import {
  Base64CodecTool,
  EncryptionPlaygroundTool,
  HashGeneratorTool,
  HmacGeneratorTool,
} from "@/modules/toolkit/components/utilities/CryptoUtilities";
import {
  DnsLookupTool,
  IpConverterTool,
  PortReferenceTool,
  SubnetCalculatorTool,
} from "@/modules/toolkit/components/utilities/NetworkingUtilities";
import {
  AsciiConverterTool,
  FileSignatureAnalyzerTool,
  LinuxCommandReferenceTool,
  PasswordEntropyTool,
  PcapMetadataAnalyzerTool,
} from "@/modules/toolkit/components/utilities/SystemSecurityUtilities";
import {
  HtmlEncoderTool,
  HttpHeaderAnalyzerTool,
  HttpRequestBuilderTool,
  JsonFormatterTool,
  JwtDecoderTool,
  RegexTesterTool,
  UrlEncoderTool,
} from "@/modules/toolkit/components/utilities/WebSecurityUtilities";

export function UtilityWorkbench({ slug }: { slug: string }): React.JSX.Element {
  switch (slug) {
    case "subnet-calculator":
      return <SubnetCalculatorTool />;
    case "ip-converter":
      return <IpConverterTool />;
    case "port-reference":
      return <PortReferenceTool />;
    case "dns-lookup":
      return <DnsLookupTool />;
    case "http-header-analyzer":
      return <HttpHeaderAnalyzerTool />;
    case "jwt-decoder":
      return <JwtDecoderTool />;
    case "url-encoder":
      return <UrlEncoderTool />;
    case "html-encoder":
      return <HtmlEncoderTool />;
    case "http-request-builder":
      return <HttpRequestBuilderTool />;
    case "json-formatter":
      return <JsonFormatterTool />;
    case "regex-tester":
      return <RegexTesterTool />;
    case "hash-generator":
      return <HashGeneratorTool />;
    case "base64-codec":
      return <Base64CodecTool />;
    case "hmac-generator":
      return <HmacGeneratorTool />;
    case "encryption-playground":
      return <EncryptionPlaygroundTool />;
    case "linux-command-reference":
      return <LinuxCommandReferenceTool />;
    case "ascii-converter":
      return <AsciiConverterTool />;
    case "file-signature-analyzer":
      return <FileSignatureAnalyzerTool />;
    case "password-entropy-estimator":
      return <PasswordEntropyTool />;
    case "pcap-metadata-analyzer":
      return <PcapMetadataAnalyzerTool />;
    default:
      return (
        <p role="alert" className="text-sm text-destructive">
          Unknown toolkit utility: {slug}
        </p>
      );
  }
}
