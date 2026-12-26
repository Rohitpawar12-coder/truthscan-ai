"""Model architecture: ImageNet-pretrained EfficientNet-B0 with a single-logit head.

Label convention everywhere in the project: 0 = real, 1 = fake. sigmoid(logit) = P(fake).
"""
ARCH = "efficientnet_b0"


def build_model(pretrained: bool = False):
    import torch.nn as nn
    from torchvision.models import EfficientNet_B0_Weights, efficientnet_b0

    model = efficientnet_b0(weights=EfficientNet_B0_Weights.DEFAULT if pretrained else None)
    in_features = model.classifier[1].in_features
    model.classifier = nn.Sequential(nn.Dropout(p=0.4, inplace=True), nn.Linear(in_features, 1))
    return model
